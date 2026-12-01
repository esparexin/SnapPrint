import { useEffect, type RefObject } from 'react';

export function useHomeWorkflowScroll(
  sectionRef: RefObject<HTMLElement | null>,
  sceneRef: RefObject<HTMLDivElement | null>,
  trackRef: RefObject<HTMLOListElement | null>
) {
  useEffect(() => {
    const section = sectionRef.current;
    const scene = sceneRef.current;
    const track = trackRef.current;
    const first = track?.firstElementChild;
    const last = track?.lastElementChild;
    if (
      !section ||
      !scene ||
      !(first instanceof HTMLElement) ||
      !(last instanceof HTMLElement) ||
      typeof ResizeObserver === 'undefined' ||
      typeof IntersectionObserver === 'undefined'
    )
      return;

    const mobile = window.matchMedia(
      '(max-width: 540px) and (min-height: 440px) and (prefers-reduced-motion: no-preference)'
    );
    let frame = 0;
    let stickyTop = 0;
    let distance = 0;
    let travel = 0;
    let lastProgress = -1;

    function paint() {
      frame = 0;
      if (!section || !scene) return;
      const progress =
        distance > 0
          ? Math.max(0, Math.min(1, (stickyTop - section.getBoundingClientRect().top) / distance))
          : 0;
      if (progress === lastProgress) return;
      lastProgress = progress;
      scene.style.setProperty('--home-rail-offset', `${-progress * travel}px`);
      scene.style.setProperty('--home-rail-progress', String(progress));
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    const size = new ResizeObserver(() => {
      stickyTop = Number.parseFloat(getComputedStyle(scene).top) || 0;
      distance = Math.max(0, section.clientHeight - scene.offsetHeight);
      travel = last.offsetLeft - first.offsetLeft;
      lastProgress = -1;
      schedule();
    });
    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) window.addEventListener('scroll', schedule, { passive: true });
        else window.removeEventListener('scroll', schedule);
        schedule();
      },
      { rootMargin: '100px' }
    );

    function update() {
      size.disconnect();
      near.disconnect();
      window.removeEventListener('scroll', schedule);
      if (!section || !scene) return;
      if (!mobile.matches) {
        delete section.dataset.scrollLinked;
        return;
      }
      section.dataset.scrollLinked = '';
      size.observe(section);
      size.observe(scene);
      near.observe(section);
    }

    mobile.addEventListener('change', update);
    update();

    return () => {
      mobile.removeEventListener('change', update);
      size.disconnect();
      near.disconnect();
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
      delete section.dataset.scrollLinked;
    };
  }, [sectionRef, sceneRef, trackRef]);
}
