import 'virtual:work.css';

// The front door's loops play while they are on screen and stop when they
// leave it, as the landing's previews do. Under reduced motion they never
// start, and their poster, the loop's first frame, stands in.
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const videos = [...document.querySelectorAll('.work-visual video')];
const inView = new Set();

function update(video) {
  if (inView.has(video) && !reduce.matches) {
    // A browser that refuses autoplay keeps the poster, which is the loop's
    // first frame anyway.
    video.play().catch(() => {});
  } else {
    video.pause();
  }
}

const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) inView.add(target); else inView.delete(target);
    update(target);
  }
});
videos.forEach(v => observer.observe(v));
reduce.addEventListener('change', () => videos.forEach(update));
