const svgSet = {
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />',
  house:
    '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />\n  <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />',
  network:
    '<rect x="16" y="16" width="6" height="6" rx="1" />\n  <rect x="2" y="16" width="6" height="6" rx="1" />\n  <rect x="9" y="2" width="6" height="6" rx="1" />\n  <path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" />\n  <path d="M12 12V8" />',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />\n  <circle cx="9" cy="7" r="4" />\n  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />\n  <path d="M16 3.13a4 4 0 0 1 0 7.75" />',
  settings:
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />\n  <circle cx="12" cy="12" r="3" />',
  "book-open":
    '<path d="M12 7v14" />\n  <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />',
  folder:
    '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />',
  "folder-open":
    '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />\n  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" />\n  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />',
  "qr-code":
    '<rect width="5" height="5" x="3" y="3" rx="1" />\n  <rect width="5" height="5" x="16" y="3" rx="1" />\n  <rect width="5" height="5" x="3" y="16" rx="1" />\n  <path d="M21 16h-3a2 2 0 0 0-2 2v3" />\n  <path d="M21 21v.01" />\n  <path d="M12 7v3a2 2 0 0 1-2 2H7" />\n  <path d="M3 12h.01" />\n  <path d="M12 3h.01" />\n  <path d="M12 16v.01" />\n  <path d="M16 12h1" />\n  <path d="M21 12v.01" />\n  <path d="M12 21v-1" />',
  power: '<path d="M12 2v10" />\n  <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />',
  "hard-drive":
    '<line x1="22" x2="2" y1="12" y2="12" />\n  <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />\n  <line x1="6" x2="6.01" y1="16" y2="16" />\n  <line x1="10" x2="10.01" y1="16" y2="16" />',
  "chart-no-axes-combined":
    '<path d="M12 16v5" />\n  <path d="M16 14v7" />\n  <path d="M20 10v11" />\n  <path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15" />\n  <path d="M4 18v3" />\n  <path d="M8 14v7" />',
  "log-out":
    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />\n  <polyline points="16 17 21 12 16 7" />\n  <line x1="21" x2="9" y1="12" y2="12" />',
  "user-plus":
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />\n  <circle cx="9" cy="7" r="4" />\n  <line x1="19" x2="19" y1="8" y2="14" />\n  <line x1="22" x2="16" y1="11" y2="11" />',
  globe:
    '<circle cx="12" cy="12" r="10" />\n  <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />\n  <path d="M2 12h20" />',
  terminal:
    '<polyline points="4 17 10 11 4 5" />\n  <line x1="12" x2="20" y1="19" y2="19" />',
  "ellipsis-vertical":
    '<circle cx="12" cy="12" r="1" />\n  <circle cx="12" cy="5" r="1" />\n  <circle cx="12" cy="19" r="1" />',
  pencil:
    '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />\n  <path d="m15 5 4 4" />',
  plus: '<path d="M5 12h14" />\n  <path d="M12 5v14" />',
  "circle-plus":
    '<circle cx="12" cy="12" r="10" />\n  <path d="M8 12h8" />\n  <path d="M12 8v8" />',
  check: '<path d="M20 6 9 17l-5-5" />',
  x: '<path d="M18 6 6 18" />\n  <path d="m6 6 12 12" />',
  "chevron-right": '<path d="m9 18 6-6-6-6" />',
  "chevron-left": '<path d="m15 18-6-6 6-6" />',
  "chevron-down": '<path d="m6 9 6 6 6-6" />',
  "arrow-up": '<path d="m5 12 7-7 7 7" />\n  <path d="M12 19V5" />',
  "arrow-down": '<path d="M12 5v14" />\n  <path d="m19 12-7 7-7-7" />',
  upload:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />\n  <polyline points="17 8 12 3 7 8" />\n  <line x1="12" x2="12" y1="3" y2="15" />',
  download:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />\n  <polyline points="7 10 12 15 17 10" />\n  <line x1="12" x2="12" y1="15" y2="3" />',
  "trash-2":
    '<path d="M3 6h18" />\n  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />\n  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />\n  <line x1="10" x2="10" y1="11" y2="17" />\n  <line x1="14" x2="14" y1="11" y2="17" />',
  image:
    '<rect width="18" height="18" x="3" y="3" rx="2" ry="2" />\n  <circle cx="9" cy="9" r="2" />\n  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />',
  video:
    '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />\n  <rect x="2" y="6" width="14" height="12" rx="2" />',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />\n  <path d="M14 2v4a2 2 0 0 0 2 2h4" />',
  "file-plus":
    '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />\n  <path d="M14 2v4a2 2 0 0 0 2 2h4" />\n  <path d="M9 15h6" />\n  <path d="M12 18v-6" />',
  search: '<circle cx="11" cy="11" r="8" />\n  <path d="m21 21-4.3-4.3" />',
  "folder-plus":
    '<path d="M12 10v6" />\n  <path d="M9 13h6" />\n  <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />\n  <circle cx="12" cy="12" r="3" />',
  "eye-off":
    '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />\n  <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />\n  <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />\n  <path d="m2 2 20 20" />',
  "file-archive":
    '<path d="M10 12v-1" />\n  <path d="M10 18v-2" />\n  <path d="M10 7V6" />\n  <path d="M14 2v4a2 2 0 0 0 2 2h4" />\n  <path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01" />\n  <circle cx="10" cy="20" r="2" />',
  "key-round":
    '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" />\n  <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />',
  "shield-check":
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />\n  <path d="m9 12 2 2 4-4" />',
  list: '<path d="M3 12h.01" />\n  <path d="M3 18h.01" />\n  <path d="M3 6h.01" />\n  <path d="M8 12h13" />\n  <path d="M8 18h13" />\n  <path d="M8 6h13" />',
  "layout-grid":
    '<rect width="7" height="7" x="3" y="3" rx="1" />\n  <rect width="7" height="7" x="14" y="3" rx="1" />\n  <rect width="7" height="7" x="14" y="14" rx="1" />\n  <rect width="7" height="7" x="3" y="14" rx="1" />',
  clipboard:
    '<rect width="8" height="4" x="8" y="2" rx="1" ry="1" />\n  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />',
  scissors:
    '<circle cx="6" cy="6" r="3" />\n  <path d="M8.12 8.12 12 12" />\n  <path d="M20 4 8.12 15.88" />\n  <circle cx="6" cy="18" r="3" />\n  <path d="M14.8 14.8 20 20" />',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />\n  <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />\n  <path d="M7 3v4a1 1 0 0 0 1 1h7" />',
  "refresh-cw":
    '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />\n  <path d="M21 3v5h-5" />\n  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />\n  <path d="M8 16H3v5" />',
  play: '<polygon points="6 3 20 12 6 21 6 3" />',
  clock:
    '<circle cx="12" cy="12" r="10" />\n  <polyline points="12 6 12 12 16 14" />',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />',
  menu: '<line x1="4" x2="20" y1="12" y2="12" />\n  <line x1="4" x2="20" y1="6" y2="6" />\n  <line x1="4" x2="20" y1="18" y2="18" />',
  "circle-help":
    '<circle cx="12" cy="12" r="10" />\n  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />\n  <path d="M12 17h.01" />',
  "circle-alert":
    '<circle cx="12" cy="12" r="10" />\n  <line x1="12" x2="12" y1="8" y2="12" />\n  <line x1="12" x2="12.01" y1="16" y2="16" />',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />\n  <path d="M7 11V7a5 5 0 0 1 10 0v4" />',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />\n  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />',
  logs: '<path d="M13 12h8" />\n  <path d="M13 18h8" />\n  <path d="M13 6h8" />\n  <path d="M3 12h1" />\n  <path d="M3 18h1" />\n  <path d="M3 6h1" />\n  <path d="M8 12h1" />\n  <path d="M8 18h1" />\n  <path d="M8 6h1" />',
  "external-link":
    '<path d="M15 3h6v6" />\n  <path d="M10 14 21 3" />\n  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />',
  wifi: '<path d="M12 20h.01" />\n  <path d="M2 8.82a15 15 0 0 1 20 0" />\n  <path d="M5 12.859a10 10 0 0 1 14 0" />\n  <path d="M8.5 16.429a5 5 0 0 1 7 0" />',
  activity:
    '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />',
  layers:
    '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" />\n  <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" />\n  <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />',
  "audio-lines":
    '<path d="M2 10v3" />\n  <path d="M6 6v11" />\n  <path d="M10 3v18" />\n  <path d="M14 8v7" />\n  <path d="M18 5v13" />\n  <path d="M22 10v3" />',
  "rotate-ccw":
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />\n  <path d="M3 3v5h5" />',
  pause:
    '<rect x="14" y="4" width="4" height="16" rx="1" />\n  <rect x="6" y="4" width="4" height="16" rx="1" />',
  server:
    '<rect width="20" height="8" x="2" y="2" rx="2" ry="2" />\n  <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />\n  <line x1="6" x2="6.01" y1="6" y2="6" />\n  <line x1="6" x2="6.01" y1="18" y2="18" />',
  "arrow-left": '<path d="m12 19-7-7 7-7" />\n  <path d="M19 12H5" />',
  "circle-stop":
    '<circle cx="12" cy="12" r="10" />\n  <rect x="9" y="9" width="6" height="6" rx="1" />',
  "circle-play":
    '<circle cx="12" cy="12" r="10" />\n  <polygon points="10 8 16 12 10 16 10 8" />',
};
function icon(n) {
  return (
    '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85">' +
    svgSet[n] +
    "</svg>"
  );
}
svgSet["package"] =
  '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />\n  <path d="M12 22V12" />\n  <path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" />\n  <path d="m7.5 4.27 9 5.15" />';
svgSet["folder-closed"] =
  '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />\n  <path d="M2 10h20" />';
svgSet["book"] =
  '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />';
svgSet["expand"] =
  '<path d="m21 21-6-6m6 6v-4.8m0 4.8h-4.8" />\n  <path d="M3 16.2V21m0 0h4.8M3 21l6-6" />\n  <path d="M21 7.8V3m0 0h-4.8M21 3l-6 6" />\n  <path d="M3 7.8V3m0 0h4.8M3 3l6 6" />';
svgSet["columns-2"] =
  '<rect width="18" height="18" x="3" y="3" rx="2" />\n  <path d="M12 3v18" />';
svgSet["panels-top-left"] =
  '<rect width="18" height="18" x="3" y="3" rx="2" />\n  <path d="M3 9h18" />\n  <path d="M9 21V9" />';
svgSet["radio"] =
  '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />\n  <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />\n  <circle cx="12" cy="12" r="2" />\n  <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />\n  <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />';
svgSet["router"] =
  '<rect width="20" height="8" x="2" y="14" rx="2" />\n  <path d="M6.01 18H6" />\n  <path d="M10.01 18H10" />\n  <path d="M15 10v4" />\n  <path d="M17.84 7.17a4 4 0 0 0-5.66 0" />\n  <path d="M20.66 4.34a8 8 0 0 0-11.31 0" />';
svgSet["signal"] =
  '<path d="M2 20h.01" />\n  <path d="M7 20v-4" />\n  <path d="M12 20v-8" />\n  <path d="M17 20V8" />\n  <path d="M22 4v16" />';
svgSet["shield"] =
  '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />';
svgSet["smartphone"] =
  '<rect width="14" height="20" x="5" y="2" rx="2" ry="2" />\n  <path d="M12 18h.01" />';
svgSet["cable"] =
  '<path d="M17 21v-2a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1" />\n  <path d="M19 15V6.5a1 1 0 0 0-7 0v11a1 1 0 0 1-7 0V9" />\n  <path d="M21 21v-2h-4" />\n  <path d="M3 5h4V3" />\n  <path d="M7 5a1 1 0 0 1 1 1v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1V3" />';
svgSet["chevrons-right"] =
  '<path d="m6 17 5-5-5-5" />\n  <path d="m13 17 5-5-5-5" />';
svgSet["chevron-up"] = '<path d="m18 15-6-6-6 6" />';
svgSet["arrow-up-right"] = '<path d="M7 7h10v10" />\n  <path d="M7 17 17 7" />';
svgSet["user-round"] =
  '<circle cx="12" cy="8" r="5" />\n  <path d="M20 21a8 8 0 0 0-16 0" />';
svgSet["circle-check-big"] =
  '<path d="M21.801 10A10 10 0 1 1 17 3.335" />\n  <path d="m9 11 3 3L22 4" />';
svgSet["fingerprint"] =
  '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />\n  <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />\n  <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />\n  <path d="M2 12a10 10 0 0 1 18-6" />\n  <path d="M2 16h.01" />\n  <path d="M21.8 16c.2-2 .131-5.354 0-6" />\n  <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />\n  <path d="M8.65 22c.21-.66.45-1.32.57-2" />\n  <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />';
svgSet["book-marked"] =
  '<path d="M10 2v8l3-3 3 3V2" />\n  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />';
svgSet["laptop"] =
  '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16" />';
svgSet["plug"] =
  '<path d="M12 22v-5" />\n  <path d="M9 8V2" />\n  <path d="M15 8V2" />\n  <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />';
svgSet["waypoints"] =
  '<circle cx="12" cy="4.5" r="2.5" />\n  <path d="m10.2 6.3-3.9 3.9" />\n  <circle cx="4.5" cy="12" r="2.5" />\n  <path d="M7 12h10" />\n  <circle cx="19.5" cy="12" r="2.5" />\n  <path d="m13.8 17.7 3.9-3.9" />\n  <circle cx="12" cy="19.5" r="2.5" />';
svgSet["library"] =
  '<path d="m16 6 4 14" />\n  <path d="M12 6v14" />\n  <path d="M8 8v12" />\n  <path d="M4 4v16" />';
svgSet["badge-check"] =
  '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />\n  <path d="m9 12 2 2 4-4" />';
svgSet.kinoko =
  '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3.2 14C1.5 14 .3 12.4.8 10.5 2.4 4.4 6.9 1 12 1s9.6 3.4 11.2 9.5c.5 1.9-.7 3.5-2.4 3.5h-3.3l1.1 3.7c.7 3.3-2.8 5.3-6.6 5.3s-7.3-2-6.6-5.3L6.5 14H3.2zm4.6 4.3c-.4 1.7 2.2 2.6 4.2 2.6s4.6-.9 4.2-2.6L15 14H9l-1.2 4.3zM9.6 6.2a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 0 0-4.8 0zM4.3 10a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 0 0-3.4 0zm12 0a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 0 0-3.4 0z"/><path d="M10.5 16.6v1m3-1v1" stroke-width="1.3"/>';
