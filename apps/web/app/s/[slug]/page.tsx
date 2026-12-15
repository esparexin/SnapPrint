import type { Viewport } from 'next';
import { PublicStudio } from '@snapprint/contracts';
import { CustomerStudioView } from './customer-studio-view';
import { fetchPublicStudio } from '../../../src/customer-client';
import { classifyStorefrontSsrError } from '../../../src/storefront-ssr-recovery';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

// Enforce dynamic server rendering for real-time shop availability and pricing
export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface StudioLandingPageProps {
  params: Promise<{ slug: string }>;
}

export default async function StudioLandingPage({ params }: StudioLandingPageProps) {
  const { slug } = await params;
  let initialStudio: PublicStudio | null = null;
  let initialError: string | null = null;
  let initialErrorStatus: number | undefined;
  let initialErrorCode: string | undefined;

  try {
    initialStudio = await fetchPublicStudio(slug);
  } catch (err: unknown) {
    const classified = classifyStorefrontSsrError(err);
    initialError = classified.message;
    initialErrorStatus = classified.statusCode;
    initialErrorCode = classified.code;
  }

  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <CustomerStudioView
        slug={slug}
        initialStudio={initialStudio}
        initialError={initialError}
        initialErrorStatus={initialErrorStatus}
        initialErrorCode={initialErrorCode}
      />
    </main>
  );
}
