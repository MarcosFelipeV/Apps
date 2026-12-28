import React from 'react';

interface CrownLogoProps {
  className?: string;
}

export const CrownLogo: React.FC<CrownLogoProps> = ({ className = 'w-6 h-5' }) => {
  return (
    <svg
      viewBox="0 0 36 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="menueCrownGrad" x1="2" y1="3" x2="34" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6CFA0" />
          <stop offset="50%" stopColor="#C9A96E" />
          <stop offset="100%" stopColor="#9D7F49" />
        </linearGradient>
      </defs>
      <path
        d="M4.5 20.5L2.5 8.5L11 14L18 4.5L25 14L33.5 8.5L31.5 20.5H4.5Z"
        fill="url(#menueCrownGrad)"
        fillOpacity="0.16"
        stroke="url(#menueCrownGrad)"
        strokeWidth="1.65"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M5.5 24H30.5"
        stroke="url(#menueCrownGrad)"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="18" cy="3.2" r="1.45" fill="#E6CFA0" />
      <circle cx="2.5" cy="7.2" r="1.2" fill="#DFC28D" />
      <circle cx="33.5" cy="7.2" r="1.2" fill="#DFC28D" />
      <path d="M18 14L19.6 16.4L18 18.8L16.4 16.4L18 14Z" fill="#E6CFA0" />
    </svg>
  );
};
