/**
 * Flat Tamil Nadu sunset illustration featuring a temple gopuram and swaying coconut palms.
 */
export function renderTempleSunsetBannerSVG(): string {
  return `
  <svg viewBox="0 0 800 132" preserveAspectRatio="xMidYMax slice" class="w-full h-24 sm:h-28 block" aria-hidden="true">
    <defs>
      <linearGradient id="tnSunsetSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F6C36B" />
        <stop offset="52%" stop-color="#EB9443" />
        <stop offset="100%" stop-color="#14573A" />
      </linearGradient>
      <linearGradient id="sunGlow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFF4C2" />
        <stop offset="100%" stop-color="#F29F3D" />
      </linearGradient>
    </defs>

    <!-- Warm sunset sky -->
    <rect width="800" height="132" fill="url(#tnSunsetSky)" />

    <!-- Setting sun behind gopuram -->
    <circle cx="400" cy="88" r="46" fill="url(#sunGlow)" opacity="0.92" />
    <circle cx="400" cy="88" r="60" fill="#FFE6A3" opacity="0.24" />

    <!-- Soft distant hills -->
    <path d="M0 116 Q160 92 330 112 T640 108 T800 116 L800 132 L0 132 Z" fill="#1F6D4B" opacity="0.55" />

    <!-- Left Coconut Palm Trees -->
    <g fill="#0E3E29">
      <path d="M84 132 Q94 94 102 64 L108 65 Q101 96 93 132 Z" />
      <path d="M105 65 Q76 52 54 64 Q78 62 103 68 Z" />
      <path d="M105 65 Q80 38 62 42 Q85 48 104 65 Z" />
      <path d="M106 64 Q106 34 124 30 Q114 48 108 65 Z" />
      <path d="M106 65 Q134 46 156 58 Q130 58 106 67 Z" />
      <path d="M106 66 Q130 68 144 84 Q124 75 105 68 Z" />

      <path d="M148 132 Q144 106 138 86 L143 85 Q150 105 155 132 Z" opacity="0.88" />
      <path d="M140 86 Q118 76 102 85 Q122 83 139 88 Z" opacity="0.88" />
      <path d="M141 85 Q136 62 152 60 Q146 73 142 86 Z" opacity="0.88" />
      <path d="M142 86 Q164 74 180 84 Q160 83 142 88 Z" opacity="0.88" />
    </g>

    <!-- Right Coconut Palm Trees -->
    <g fill="#0E3E29">
      <path d="M716 132 Q706 94 698 64 L692 65 Q699 96 707 132 Z" />
      <path d="M695 65 Q724 52 746 64 Q722 62 697 68 Z" />
      <path d="M695 65 Q720 38 738 42 Q715 48 696 65 Z" />
      <path d="M694 64 Q694 34 676 30 Q686 48 692 65 Z" />
      <path d="M694 65 Q666 46 644 58 Q670 58 694 67 Z" />
      <path d="M694 66 Q670 68 656 84 Q676 75 695 68 Z" />

      <path d="M652 132 Q656 106 662 86 L657 85 Q650 105 645 132 Z" opacity="0.88" />
      <path d="M660 86 Q682 76 698 85 Q678 83 661 88 Z" opacity="0.88" />
      <path d="M659 85 Q664 62 648 60 Q654 73 658 86 Z" opacity="0.88" />
      <path d="M658 86 Q636 74 620 84 Q640 83 658 88 Z" opacity="0.88" />
    </g>

    <!-- Temple Gopuram Silhouette (Tiered Dravidian Architecture) -->
    <g fill="#103F2B">
      <!-- Ground compound wall -->
      <rect x="260" y="114" width="280" height="18" />
      <!-- Base tier -->
      <rect x="344" y="96" width="112" height="22" />
      <!-- Gateway arch -->
      <rect x="387" y="102" width="26" height="30" rx="13" fill="#F2AA48" opacity="0.9" />
      <!-- Tier 2 -->
      <rect x="352" y="81" width="96" height="15" />
      <!-- Tier 3 -->
      <rect x="360" y="67" width="80" height="14" />
      <!-- Tier 4 -->
      <rect x="368" y="54" width="64" height="13" />
      <!-- Tier 5 -->
      <rect x="376" y="42" width="48" height="12" />
      <!-- Crown (Sala Shikhara) -->
      <path d="M379 42 Q400 26 421 42 Z" />
      <!-- Kalasam finials -->
      <circle cx="387" cy="27" r="2.2" fill="#E8A317" />
      <circle cx="400" cy="24" r="2.8" fill="#E8A317" />
      <circle cx="413" cy="27" r="2.2" fill="#E8A317" />
      <rect x="386" y="29" width="2" height="6" fill="#E8A317" />
      <rect x="399" y="26" width="2" height="8" fill="#E8A317" />
      <rect x="412" y="29" width="2" height="6" fill="#E8A317" />
    </g>

    <!-- Gopuram horizontal carved bands -->
    <g stroke="#E8A317" stroke-opacity="0.55" stroke-width="1.2">
      <line x1="346" y1="96" x2="454" y2="96" />
      <line x1="354" y1="81" x2="446" y2="81" />
      <line x1="362" y1="67" x2="438" y2="67" />
      <line x1="370" y1="54" x2="430" y2="54" />
      <line x1="378" y1="42" x2="422" y2="42" />
    </g>

    <!-- Foreground base -->
    <rect x="0" y="124" width="800" height="8" fill="#14573A" />
  </svg>`;
}
