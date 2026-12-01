'use client';

import React, { useRef } from 'react';
import styles from './home-landing.module.css';
import { useHomeWorkflowScroll } from './use-home-workflow-scroll';

const steps = [
  {
    title: 'Put your QR on the counter',
    description: 'Customers open your shop’s order page on their phone.',
  },
  {
    title: 'Let customers choose',
    description: 'They upload a file and see the price using your shop rates.',
  },
  {
    title: 'Manage orders at the shop',
    description: 'Review incoming orders from your Shop Portal.',
  },
];

export function HomeWorkflowSection() {
  const section = useRef<HTMLElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);

  useHomeWorkflowScroll(section, scene, track);

  return (
    <section
      id="workflow"
      ref={section}
      className={styles['home-workflow']}
      aria-labelledby="home-workflow-title"
    >
      <div
        ref={scene}
        className={[styles['home-workflow-scene'], styles['home-container']].join(' ')}
      >
        <h2 id="home-workflow-title">How it works at your counter</h2>
        <div className={styles['home-workflow-rail']}>
          <ol ref={track} className={styles['home-workflow-track']}>
            {steps.map(({ title, description }, index) => (
              <li key={title}>
                <span className={styles['home-step-number']} aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className={styles['home-scroll-cue']} aria-hidden="true">
          Scroll to see all three steps <span className={styles['home-scroll-progress']} />
        </div>
      </div>
    </section>
  );
}
