'use client';

import React, { useEffect, useState } from 'react';
import { AgentPairingKeyResponse, generateAgentPairingKey } from '../../src/printer-client';
import { AgentPairingCodeCard } from './agent-pairing-code-card';
import { AgentPairingModalFooter } from './agent-pairing-modal-footer';
import { ModalSheetShell } from './modal-sheet-shell';

interface AgentPairingModalProps {
  studioId: string;
  studioName?: string;
  onClose: () => void;
}

export function AgentPairingModal({ studioId, studioName, onClose }: AgentPairingModalProps) {
  const [keyData, setKeyData] = useState<AgentPairingKeyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const requestPairingKey = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await generateAgentPairingKey(studioId);
      setKeyData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate pairing key');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    requestPairingKey();
  }, [studioId]);

  const handleCopy = async () => {
    if (!keyData?.code) return;
    try {
      await navigator.clipboard.writeText(keyData.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Fallback */
    }
  };

  return (
    <ModalSheetShell
      isOpen
      isNested
      maxWidth="480px"
      titleId="agent-pairing-title"
      title="Pair Shop PC Print Agent"
      onClose={onClose}
      contentStyle={{ padding: 0 }}
    >
      <div className="pb-safe" style={{ padding: '16px 20px' }}>
        <p style={{ margin: '0 0 16px', fontSize: '0.875rem', color: '#475569' }}>
          Connect the desktop background agent on {studioName || 'your shop computer'} to
          automatically discover and route print jobs to your local printers.
        </p>
        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              backgroundColor: '#fef2f2',
              color: '#b91c1c',
              borderRadius: '6px',
              fontSize: '0.875rem',
              marginBottom: '16px',
            }}
          >
            {error}
          </div>
        )}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
            Generating secure pairing key...
          </div>
        ) : keyData ? (
          <AgentPairingCodeCard code={keyData.code} copied={copied} onCopy={handleCopy} />
        ) : null}
        <AgentPairingModalFooter
          loading={loading}
          onRequestPairingKey={requestPairingKey}
          onClose={onClose}
        />
      </div>
    </ModalSheetShell>
  );
}
