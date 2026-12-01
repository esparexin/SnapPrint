import React from 'react';
import styles from './home-landing.module.css';

const features = [
  {
    title: 'Set your own rates',
    description:
      'Choose prices for paper sizes, colour and two-sided printing. Customers see the quote before ordering.',
  },
  {
    title: 'See orders in one queue',
    description: 'Review each file and its print settings in the Shop Portal.',
  },
  {
    title: 'Connect your Windows PC',
    description: 'Pair the SnapPrint agent and set up a compatible printer to handle print jobs.',
  },
];

export function HomeFeaturesSection() {
  return (
    <section className={styles['home-features']} aria-labelledby="home-features-title">
      <div className={[styles['home-container'], styles['home-features-layout']].join(' ')}>
        <div>
          <h2 id="home-features-title">Run orders from the shop counter</h2>
          <p>Start with your own print rates and a QR code customers can scan at the counter.</p>
        </div>
        <ul className={styles['home-feature-list']}>
          {features.map(({ title, description }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
