import React from 'react';

interface CimenLoaderProps {
  variant?: 'fullscreen' | 'panel' | 'inline';
  theme?: 'light' | 'dark';
  title?: string;
  message?: string;
  className?: string;
}

interface IsoBlockSpec {
  id: string;
  px: number;
  py: number;
  delayMs: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke: string;
}

// Painter-ordered (back-to-front by u+v, then bottom-to-top z) isometric blocks
// Grid step: ax = 16, ay = 8, height h = 16, origin top-center (60, 62)
const ARCHITECTURAL_BLOCKS: IsoBlockSpec[] = [
  // Back foundation pier (u=0, v=0, z=0)
  {
    id: 'pier-back',
    px: 60,
    py: 62,
    delayMs: 0,
    topFill: '#787D87',
    leftFill: '#4A4E56',
    rightFill: '#373A40',
    stroke: '#FFFFFF',
  },
  // East foundation span (u=1, v=0, z=0)
  {
    id: 'span-east',
    px: 76,
    py: 70,
    delayMs: 100,
    topFill: '#787D87',
    leftFill: '#4A4E56',
    rightFill: '#373A40',
    stroke: '#FFFFFF',
  },
  // West foundation span (u=0, v=1, z=0)
  {
    id: 'span-west',
    px: 44,
    py: 70,
    delayMs: 190,
    topFill: '#787D87',
    leftFill: '#4A4E56',
    rightFill: '#373A40',
    stroke: '#FFFFFF',
  },
  // Upper back core (u=0, v=0, z=1)
  {
    id: 'core-upper',
    px: 60,
    py: 46,
    delayMs: 280,
    topFill: '#8B909A',
    leftFill: '#555A64',
    rightFill: '#3F434A',
    stroke: '#FFFFFF',
  },
  // Front corner slab (u=1, v=1, z=0)
  {
    id: 'slab-front',
    px: 60,
    py: 78,
    delayMs: 370,
    topFill: '#787D87',
    leftFill: '#4A4E56',
    rightFill: '#373A40',
    stroke: '#FFFFFF',
  },
  // Upper east beam (u=1, v=0, z=1)
  {
    id: 'beam-east',
    px: 76,
    py: 54,
    delayMs: 460,
    topFill: '#8B909A',
    leftFill: '#555A64',
    rightFill: '#3F434A',
    stroke: '#FFFFFF',
  },
  // Keystone architectural cap (u=0, v=0, z=2)
  {
    id: 'keystone',
    px: 60,
    py: 30,
    delayMs: 560,
    topFill: '#FFFFFF',
    leftFill: '#E5E7EB',
    rightFill: '#D6D8DC',
    stroke: '#373A40',
  },
];

function renderIsoCubePaths(px: number, py: number, ax = 16, ay = 8, h = 16) {
  const top = `M ${px} ${py - ay} L ${px + ax} ${py} L ${px} ${py + ay} L ${px - ax} ${py} Z`;
  const left = `M ${px - ax} ${py} L ${px} ${py + ay} L ${px} ${py + ay + h} L ${px - ax} ${py + h} Z`;
  const right = `M ${px} ${py + ay} L ${px + ax} ${py} L ${px + ax} ${py + h} L ${px} ${py + ay + h} Z`;
  return { top, left, right };
}

function IsometricAssemblyMark({
  size = 104,
  theme = 'light',
}: {
  size?: number;
  theme?: 'light' | 'dark';
}) {
  const isDark = theme === 'dark';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 select-none"
    >
      {/* Architectural Isometric Blueprint Pad & Datum Crosshairs */}
      <g className="cimen-grid-pad">
        {/* Outer isometric foundation footprint */}
        <path
          d="M 60 66 L 100 86 L 60 106 L 20 86 Z"
          fill={isDark ? 'rgba(16, 185, 129, 0.08)' : '#F5F6F7'}
          stroke={isDark ? 'rgba(52, 211, 153, 0.35)' : '#D6D8DC'}
          strokeWidth="1"
        />
        {/* Inner blueprint grid lines */}
        <path
          d="M 40 76 L 80 96 M 80 76 L 40 96"
          stroke={isDark ? 'rgba(52, 211, 153, 0.25)' : '#D6D8DC'}
          strokeWidth="0.9"
          strokeDasharray="2 2"
        />
        {/* Compass registration ticks */}
        <path
          d="M 60 61 L 60 66 M 60 106 L 60 111 M 15 86 L 20 86 M 100 86 L 105 86"
          stroke={isDark ? '#34D399' : '#9CA0A8'}
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>

      {/* Stepped Isometric Construction Blocks */}
      {ARCHITECTURAL_BLOCKS.map((block) => {
        const paths = renderIsoCubePaths(block.px, block.py);
        return (
          <g
            key={block.id}
            className="cimen-block"
            style={{ animationDelay: `${block.delayMs}ms` }}
          >
            <path
              d={paths.left}
              fill={block.leftFill}
              stroke={block.stroke}
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
            <path
              d={paths.right}
              fill={block.rightFill}
              stroke={block.stroke}
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
            <path
              d={paths.top}
              fill={block.topFill}
              stroke={block.stroke}
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

export function CimenInlineSpinner({ className = 'w-4 h-4' }: { className?: string }) {
  const cubes = [
    { px: 12, py: 9.5, delayMs: 0 },
    { px: 16.5, py: 12, delayMs: 160 },
    { px: 7.5, py: 12, delayMs: 320 },
  ];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {cubes.map((c, idx) => {
        const paths = renderIsoCubePaths(c.px, c.py, 4.5, 2.25, 4.5);
        return (
          <g
            key={idx}
            className="cimen-inline-block"
            style={{ animationDelay: `${c.delayMs}ms` }}
          >
            <path d={paths.left} fill="currentColor" fillOpacity="0.82" />
            <path d={paths.right} fill="currentColor" fillOpacity="0.62" />
            <path d={paths.top} fill="currentColor" fillOpacity="1" />
          </g>
        );
      })}
    </svg>
  );
}

export function CimenLoader({
  variant = 'fullscreen',
  theme = 'light',
  title = 'CIMEN Construction POS',
  message = 'Preparing workspace...',
  className = '',
}: CimenLoaderProps) {
  const isDark = theme === 'dark';

  if (variant === 'inline') {
    return <CimenInlineSpinner className={className || 'w-4 h-4'} />;
  }

  if (variant === 'panel') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-col items-center justify-center text-center py-6 px-4 ${className}`}
      >
        <IsometricAssemblyMark size={92} theme={theme} />
        <div className="mt-3 space-y-1">
          <p
            className={`text-sm font-semibold tracking-tight font-display ${
              isDark ? 'text-white' : 'text-[#373A40]'
            }`}
          >
            {title}
          </p>
          <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-[#686D76]'}`}>
            {message}
          </p>
        </div>
        <div
          className={`mt-4 w-40 h-[2px] rounded-full overflow-hidden ${
            isDark ? 'bg-white/10' : 'bg-[#E5E7EB]'
          }`}
          aria-hidden="true"
        >
          <div
            className={`h-full w-1/2 rounded-full cimen-datum-bar ${
              isDark ? 'bg-emerald-400' : 'bg-[#373A40]'
            }`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`min-h-screen bg-[#EEEEEE] text-[#373A40] flex items-center justify-center p-6 ${className}`}
    >
      <div className="w-full max-w-sm bg-white border border-[#D6D8DC] rounded-lg px-8 py-8 flex flex-col items-center text-center">
        <IsometricAssemblyMark size={108} />
        <div className="mt-4 space-y-1.5">
          <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#686D76]">
            Materials &amp; Billing System
          </p>
          <h1 className="text-lg font-semibold text-[#373A40] tracking-tight font-display">
            {title}
          </h1>
          <p className="text-sm text-[#686D76]">{message}</p>
        </div>
        <div
          className="mt-5 w-44 h-[2px] bg-[#E5E7EB] rounded-full overflow-hidden"
          aria-hidden="true"
        >
          <div className="h-full w-1/2 bg-[#373A40] rounded-full cimen-datum-bar" />
        </div>
      </div>
    </div>
  );
}
