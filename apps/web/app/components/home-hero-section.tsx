import React from 'react';
import styles from './home-landing.module.css';
import Link from 'next/link';
import { HomeHeroPreview } from './home-hero-preview';

export function HomeHeroSection() {
  return (
    <section
      className={[styles['home-hero'], styles['home-container']].join(' ')}
      aria-labelledby="home-title"
    >
      <div className={styles['home-pitch']}>
        <p className={styles['home-eyebrow']}>For Xerox shops and copy centres</p>
        <h1 id="home-title">Print orders made easy with your shop QR.</h1>
        <p className={styles['home-description']}>
          Customers scan, upload and choose their print options. You see the order in your shop
          queue.
        </p>
        <div className={styles['home-actions']}>
          <Link
            href="/portal?action=register"
            className={[styles['home-button'], styles['home-button-primary']].join(' ')}
          >
            Register your shop
          </Link>
          <a
            href="#workflow"
            className={[styles['home-button'], styles['home-button-secondary']].join(' ')}
          >
            How it works
          </a>
        </div>
        <p className={styles['home-requirement']}>
          Windows PC and compatible printer required for printing
        </p>
      </div>
      <HomeHeroPreview />
    </section>
  );
}
