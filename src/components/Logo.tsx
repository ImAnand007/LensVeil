// A lens with a veil drawn across it: slats that thin out until the view is clear.
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="currentColor" aria-hidden>
      <clipPath id="lens"><circle cx="20" cy="20" r="19"/></clipPath>
      <g clipPath="url(#lens)">
        <path d="M0 0h16v40H0zM18.5 0h6v40h-6zM27.5 0h4v40h-4zM34.5 0h2.4v40h-2.4z"/>
      </g>
    </svg>
  );
}
