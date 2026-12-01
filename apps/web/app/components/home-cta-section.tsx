import React from 'react';
import styles from './home-landing.module.css';
import Link from 'next/link';

export function HomeCtaSection() {
  return (
    <section
      className={[styles['home-signup'], styles['home-container']].join(' ')}
      aria-labelledby="home-signup-title"
    >
      <div>
        <h2 id="home-signup-title">Set up your shop QR</h2>
        <p>Register your shop to create a counter QR and configure your print rates.</p>
      </div>
      <Link
        href="/portal?action=register"
        className={[styles['home-button'], styles['home-button-primary']].join(' ')}
      >
        Register your shop
      </Link>
    </section>
  );
}
