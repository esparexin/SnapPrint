import ts from 'typescript';

const managedReads: Readonly<Record<string, readonly string[]>> = {
  'order-client': ['fetchOperatorOrderQueue', 'fetchOperatorDocumentBlob', 'fetchOrderDetails'],
  'print-queue-client': ['fetchStudioPrintJobs'],
  'workspace-client': ['fetchStudioMetrics'],
  'printer-capability-client': ['fetchStudioPaperSizes'],
  'platform-admin-client': [
    'getPlatformMetrics',
    'listPlatformStudios',
    'listPlatformAuditLogs',
    'listPlatformUsers',
    'listDeletedUsers',
    'getPlatformStudioDetails',
  ],
  'platform-admin-printer-client': [
    'getAdminStudioPrinters',
    'getAdminStudioReportSummary',
    'listAdminStudioOrders',
    'listAdminStudioPrintJobs',
  ],
  'platform-plans-client': ['listPlatformSubscriptionPlans'],
};

const localAssetFetchSources = new Set([
  'apps/web/app/hooks/use-customer-document-preview.ts',
  'apps/web/app/s/[slug]/smart-crop.worker.ts',
]);
const eventOwner = 'apps/web/app/hooks/use-studio-events.ts';

function nodeName(expression: ts.Expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return undefined;
}

export function findRequestGovernanceViolations(path: string, content: string): string[] {
  const sourcePath = path.replaceAll('\\', '/');
  if (!sourcePath.startsWith('apps/web/app/') || /\.test\.[jt]sx?$/.test(sourcePath)) return [];
  const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true);
  const managedImports = new Set<string>();
  const namespaces = new Map<string, readonly string[]>();
  const sharedEvents = new Set<string>();
  const violations: string[] = [];

  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const specifier = statement.moduleSpecifier.text;
    const moduleName =
      specifier
        .split('/')
        .at(-1)
        ?.replace(/\.[jt]s$/, '') ?? '';
    const binding = statement.importClause?.namedBindings;
    const names = managedReads[moduleName];
    if (binding && ts.isNamespaceImport(binding) && names) namespaces.set(binding.name.text, names);
    if (!binding || !ts.isNamedImports(binding)) continue;
    for (const element of binding.elements) {
      const imported = element.propertyName?.text ?? element.name.text;
      if (names?.includes(imported)) managedImports.add(element.name.text);
      if (specifier === '@snapprint/contracts' && imported.startsWith('StudioRealtimeEvent')) {
        sharedEvents.add(imported);
      }
    }
  }

  function add(node: ts.Node, message: string) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    violations.push(`${sourcePath}:${line + 1} ${message}`);
  }

  function isManaged(expression: ts.Expression) {
    if (ts.isIdentifier(expression)) return managedImports.has(expression.text);
    if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)) {
      return namespaces.get(expression.expression.text)?.includes(expression.name.text);
    }
    return false;
  }

  function insideRequestLoader(node: ts.Node) {
    for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent) {
      if (ts.isCallExpression(parent) && parent.arguments[1] === child) {
        const owner = nodeName(parent.expression);
        if (owner === 'useServerRequest') return true;
        if (
          owner === 'read' &&
          ts.isPropertyAccessExpression(parent.expression) &&
          nodeName(parent.expression.expression) === 'browserRequests'
        )
          return true;
      }
    }
    return false;
  }

  function visit(node: ts.Node) {
    if (ts.isNewExpression(node) && nodeName(node.expression) === 'EventSource') {
      if (sourcePath !== eventOwner) add(node, 'Use the studio SSE owner for realtime events.');
    }
    if (ts.isCallExpression(node)) {
      const name = nodeName(node.expression);
      if (name === 'fetch' && !localAssetFetchSources.has(sourcePath)) {
        add(node, 'Send API calls through the typed web client transport.');
      }
      if (name === 'setInterval' && managedImports.size + namespaces.size > 0) {
        add(node, 'Put API polling in the shared request store.');
      }
      if (isManaged(node.expression) && !insideRequestLoader(node)) {
        add(node, 'Run managed resource reads inside the shared request owner.');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (
    sourcePath === eventOwner &&
    (!sharedEvents.has('StudioRealtimeEventSchema') ||
      !sharedEvents.has('StudioRealtimeEventTypeSchema'))
  ) {
    add(
      source.statements[0] ?? source,
      'Use the shared SSE parser and event names from @snapprint/contracts.'
    );
  }
  return violations;
}
