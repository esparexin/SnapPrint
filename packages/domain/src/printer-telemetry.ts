import { HardwareAlertCode } from '@snapprint/contracts';

export type AlertSeverity = 'none' | 'warning' | 'error';

const ALERT_LABELS: Record<HardwareAlertCode, string> = {
  none: 'Ready',
  paper_jam: 'Paper Jam',
  paper_out: 'Paper Out / Tray Empty',
  door_open: 'Cover / Door Open',
  toner_low: 'Toner / Ink Low',
  no_toner: 'Toner / Ink Empty',
  usb_unplugged: 'USB Cable Disconnected',
  network_unreachable: 'Network Unreachable',
  spooler_stopped: 'Windows Spooler Stopped',
  user_intervention: 'Action Required',
};

const ALERT_SEVERITIES: Record<HardwareAlertCode, AlertSeverity> = {
  none: 'none',
  paper_jam: 'error',
  paper_out: 'error',
  door_open: 'error',
  toner_low: 'warning',
  no_toner: 'error',
  usb_unplugged: 'error',
  network_unreachable: 'error',
  spooler_stopped: 'error',
  user_intervention: 'warning',
};

const TROUBLESHOOTING_HINTS: Record<HardwareAlertCode, string> = {
  none: 'Printer hardware is operating normally.',
  paper_jam: 'Open the printer access cover, gently remove jammed sheets, and close the door.',
  paper_out: 'Load appropriate paper into the input tray and ensure guide clips are aligned.',
  door_open: 'Close the printer top cover, cartridge door, or paper feeder tray securely.',
  toner_low: 'Ink or toner level is low. Prepare replacement cartridges or bottles soon.',
  no_toner: 'Ink or toner is completely exhausted. Replace cartridge to resume printing.',
  usb_unplugged: 'Ensure the USB cable is firmly connected to both the PC and the printer.',
  network_unreachable: 'Verify the printer IP address and ensure the printer is connected to LAN.',
  spooler_stopped: 'The Windows Print Spooler service stopped. Restart spoolsv.exe from services.',
  user_intervention: 'The printer requires operator assistance to continue.',
};

export function resolveHardwareAlertLabel(alert: HardwareAlertCode): string {
  return ALERT_LABELS[alert] ?? 'Unknown Status';
}

export function resolveHardwareAlertSeverity(alert: HardwareAlertCode): AlertSeverity {
  return ALERT_SEVERITIES[alert] ?? 'none';
}

export function resolveTroubleshootingHint(alert: HardwareAlertCode): string {
  return TROUBLESHOOTING_HINTS[alert] ?? 'Check physical printer connections and status.';
}

export function formatJobProgressLabel(pagesPrinted?: number, totalPages?: number): string {
  if (totalPages && totalPages > 0) {
    const printed = Math.min(Math.max(pagesPrinted ?? 0, 0), totalPages);
    const pct = Math.round((printed / totalPages) * 100);
    return `Printing page ${printed} of ${totalPages} (${pct}%)`;
  }
  return 'Processing print job';
}
