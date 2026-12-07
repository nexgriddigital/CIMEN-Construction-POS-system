import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface SpotlightMascotStageProps {
  workspaceName: string;
  isInteracting?: boolean;
}

export function SpotlightMascotStage({
  workspaceName,
  isInteracting = false,
}: SpotlightMascotStageProps) {
  return (
    <div className="w-full flex flex-col justify-between bg-gradient-to-b from-[#373A40] via-[#31343A] to-[#292C31] text-white border-b md:border-b-0 md:border-r border-[#D6D8DC]/40">
      {/* Top Business Brand Header (Preserved CIMEN Identity) */}
      <div className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6 md:px-8 md:pt-7 md:pb-5 border-b border-white/15 space-y-1.5">
        <p className="text-[11px] font-mono tracking-wider text-[#D6D8DC]">
          CIMEN
        </p>
        <h1 className="text-base sm:text-lg md:text-xl font-semibold text-white leading-snug tracking-tight font-display">
          {workspaceName}
        </h1>
      </div>

      {/* Dedicated Spotlight & Floating Robot Mascot Stage */}
      <div className="relative flex-1 flex flex-col items-center justify-center overflow-hidden px-5 pt-14 pb-6 md:pt-20 md:pb-8">
        {/* Overhead Architectural Pendant Lamp & Volumetric Studio Spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center"
        >
          {/* Pendant suspension cord */}
          <div className="w-[2px] h-4 md:h-7 bg-gradient-to-b from-white/40 to-[#686D76]" />
          {/* Lamp mounting collar & conical industrial shade */}
          <div className="relative flex flex-col items-center">
            <div className="w-5 h-2 rounded-t-md bg-[#4A4E56] border border-white/20" />
            <div className="w-20 h-6 md:w-24 md:h-7 rounded-t-full bg-gradient-to-b from-[#555A63] via-[#3E4249] to-[#2A2D32] border border-white/20 shadow-[0_6px_18px_rgba(255,255,255,0.18)] flex items-end justify-center overflow-hidden">
              <div className="w-12 h-1.5 rounded-full bg-white shadow-[0_0_16px_4px_rgba(255,255,255,0.85)]" />
            </div>
            {/* Soft bloom directly under lamp diffuser */}
            <div
              className={`w-28 h-8 -mt-2 rounded-full bg-white/30 blur-xl transition-opacity duration-300 ${
                isInteracting ? 'opacity-100' : 'opacity-80'
              }`}
            />
            {/* Volumetric crisp white/silver spotlight cone */}
            <div
              className="cimen-spotlight-glow -mt-5 w-64 sm:w-72 md:w-80 h-44 md:h-64"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(238, 238, 238, 0.12) 48%, rgba(214, 216, 220, 0.02) 86%, transparent 100%)',
                clipPath: 'polygon(36% 0%, 64% 0%, 96% 100%, 4% 100%)',
              }}
            />
          </div>
        </div>

        {/* Friendly Glowing Robot Mascot beneath the Spotlight */}
        <div className="relative z-10 flex flex-col items-center">
          {/* Ambient halo behind mascot */}
          <div
            aria-hidden="true"
            className={`absolute top-2 w-28 h-28 md:w-36 md:h-36 rounded-full bg-white/12 blur-2xl transition-transform duration-300 ${
              isInteracting ? 'scale-110' : 'scale-100'
            }`}
          />

          {/* Floating Robot Mascot SVG in CIMEN Architectural Grayscale */}
          <div className="cimen-robot-float relative">
            <svg
              viewBox="0 0 160 156"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Glowing terminal assistant robot mascot"
              className="w-28 h-28 sm:w-32 sm:h-32 md:w-36 md:h-36 drop-shadow-[0_14px_24px_rgba(0,0,0,0.38)]"
            >
              <defs>
                <linearGradient id="robotBodyGrad" x1="80" y1="34" x2="80" y2="132" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#52565F" />
                  <stop offset="55%" stopColor="#373A40" />
                  <stop offset="100%" stopColor="#26282D" />
                </linearGradient>
                <linearGradient id="robotHeadGrad" x1="80" y1="22" x2="80" y2="82" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#5E636D" />
                  <stop offset="100%" stopColor="#373A40" />
                </linearGradient>
                <linearGradient id="visorGrad" x1="46" y1="40" x2="114" y2="74" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1D1F23" />
                  <stop offset="100%" stopColor="#26292E" />
                </linearGradient>
                <linearGradient id="studioRim" x1="80" y1="20" x2="80" y2="128" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <stop offset="55%" stopColor="#D6D8DC" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#686D76" stopOpacity="0.2" />
                </linearGradient>
              </defs>

              {/* Antenna Stem & Glowing Beacon */}
              <rect x="78" y="14" width="4" height="12" rx="2" fill="#8D939E" />
              <circle cx="80" cy="11" r="6" fill="#FFFFFF" fillOpacity="0.25" />
              <circle cx="80" cy="11" r="3.8" fill="#FFFFFF" />

              {/* Side Ear Pods */}
              <rect x="33" y="47" width="8" height="20" rx="4" fill="#464A52" stroke="#D6D8DC" strokeOpacity="0.45" strokeWidth="1.2" />
              <rect x="119" y="47" width="8" height="20" rx="4" fill="#464A52" stroke="#D6D8DC" strokeOpacity="0.45" strokeWidth="1.2" />

              {/* Head Dome */}
              <rect
                x="40"
                y="26"
                width="80"
                height="56"
                rx="22"
                fill="url(#robotHeadGrad)"
                stroke="url(#studioRim)"
                strokeWidth="1.6"
              />
              {/* Top spotlight reflection highlight */}
              <path
                d="M 56 31 Q 80 27 104 31"
                stroke="#FFFFFF"
                strokeOpacity="0.65"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Dark Glass Visor */}
              <rect
                x="49"
                y="39"
                width="62"
                height="32"
                rx="13"
                fill="url(#visorGrad)"
                stroke="#D6D8DC"
                strokeOpacity="0.35"
                strokeWidth="1.2"
              />

              {/* Expressive Glowing Eyes with Natural Blink */}
              <g className="cimen-robot-blink">
                <rect x="61" y="49" width="10" height="11" rx="5" fill="#EEEEEE" />
                <circle cx="64.5" cy="52.5" r="1.8" fill="#FFFFFF" />
                <rect x="89" y="49" width="10" height="11" rx="5" fill="#EEEEEE" />
                <circle cx="92.5" cy="52.5" r="1.8" fill="#FFFFFF" />
              </g>
              {/* Friendly subtle smile line */}
              <path
                d="M 73 63.5 Q 80 67.5 87 63.5"
                stroke="#D6D8DC"
                strokeOpacity="0.8"
                strokeWidth="1.8"
                strokeLinecap="round"
              />

              {/* Neck Collar */}
              <rect x="68" y="81" width="24" height="6" rx="3" fill="#2A2D32" stroke="#D6D8DC" strokeOpacity="0.25" />

              {/* Left & Right Rounded Arms */}
              <rect
                x="28"
                y="90"
                width="13"
                height="29"
                rx="6.5"
                transform="rotate(10 28 90)"
                fill="url(#robotBodyGrad)"
                stroke="url(#studioRim)"
                strokeWidth="1.3"
              />
              <rect
                x="119"
                y="92"
                width="13"
                height="29"
                rx="6.5"
                transform="rotate(-10 119 92)"
                fill="url(#robotBodyGrad)"
                stroke="url(#studioRim)"
                strokeWidth="1.3"
              />

              {/* Torso Chassis */}
              <rect
                x="46"
                y="86"
                width="68"
                height="46"
                rx="18"
                fill="url(#robotBodyGrad)"
                stroke="url(#studioRim)"
                strokeWidth="1.5"
              />
              {/* Chest Energy Core */}
              <circle cx="80" cy="108" r="11" fill="#22252A" stroke="#D6D8DC" strokeOpacity="0.45" strokeWidth="1.2" />
              <circle cx="80" cy="108" r="6" fill="#FFFFFF" fillOpacity="0.28" />
              <circle cx="80" cy="108" r="3.2" fill="#FFFFFF" />

              {/* Thruster Base Glow */}
              <path
                d="M 64 134 L 96 134"
                stroke="#EEEEEE"
                strokeOpacity="0.6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Synchronized Floor Spotlight Pool & Floating Shadow */}
          <div
            aria-hidden="true"
            className="cimen-robot-shadow -mt-1 w-28 sm:w-32 h-3.5 rounded-full bg-white/20 blur-md"
          />
        </div>
      </div>

      {/* Bottom Workspace Assurance Copy */}
      <div className="hidden md:block px-8 pb-7 pt-4 border-t border-white/15 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-medium text-[#EEEEEE]">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Multi-Terminal Cloud Workspace</span>
        </div>
        <p className="text-xs text-[#D6D8DC]/85 leading-relaxed">
          VAT invoicing, stock levels, nearby-store credit balances, and financial
          reports synchronize across authorized terminals.
        </p>
      </div>
    </div>
  );
}
