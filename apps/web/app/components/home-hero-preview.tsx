'use client';

import React, { useEffect, useState } from 'react';
import styles from './home-landing.module.css';

const steps = [
  { icon: 'qr', name: 'Counter QR', description: 'Scan with a phone' },
  { icon: 'phone', name: 'Customer order', description: 'Upload and choose' },
  { icon: 'printer', name: 'Shop queue', description: 'Review the order' },
] as const;

export function HomeHeroPreview() {
  const [stage, setStage] = useState<'ready' | 'playing' | 'played'>('ready');

  useEffect(() => {
    if (stage !== 'playing') return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finishIfReduced = () => {
      if (motion.matches) setStage('played');
    };
    finishIfReduced();
    motion.addEventListener('change', finishIfReduced);
    return () => motion.removeEventListener('change', finishIfReduced);
  }, [stage]);

  function playDemo() {
    if (stage === 'playing') return;
    setStage(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'played' : 'playing');
  }

  return (
    <section className={styles['home-demo']} data-stage={stage} aria-labelledby="home-demo-title">
      <div className={styles['home-demo-header']}>
        <h2 id="home-demo-title">From QR to shop queue</h2>
        <button
          className={styles['home-demo-play']}
          type="button"
          aria-label="Play printer animation"
          aria-disabled={stage === 'playing'}
          onClick={playDemo}
        />
      </div>
      <ol className={styles['home-demo-steps']}>
        {steps.map(({ icon, name, description }) => (
          <li key={icon}>
            <span className={styles['home-demo-icon']} aria-hidden="true">
              <span className={styles[`home-icon-${icon}`]} />
              {icon === 'printer' && <span className={styles['home-printer-paper']} />}
            </span>
            <strong>{name}</strong>
            <span className={styles['home-demo-description']}>{description}</span>
          </li>
        ))}
      </ol>
      <div
        className={styles['home-demo-order']}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setStage('played');
        }}
      >
        <span className={styles['home-icon-document']} aria-hidden="true" />
        <div className={styles['home-demo-file']}>
          <strong>Class notes.pdf</strong>
          <span>A4 · Black &amp; white</span>
        </div>
        <span className={styles['home-demo-status']} role="status">
          {stage === 'played' ? 'In shop queue' : 'Sample order'}
        </span>
      </div>
    </section>
  );
}
