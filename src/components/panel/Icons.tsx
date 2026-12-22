/* Iconos de trazo (24×24, currentColor) dibujados para el panel. */
const P = (d: React.ReactNode) => function Icon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
};

export const IcGrid = P(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>);
export const IcHome = P(<><path d="M3.5 10.5 12 4l8.5 6.5" /><path d="M5.5 9v10.5h13V9" /><path d="M10 19.5v-5h4v5" /></>);
export const IcAlert = P(<><path d="M12 4 2.8 19.5h18.4Z" /><path d="M12 10v4.5" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>);
export const IcPlus = P(<><path d="M12 5v14M5 12h14" /></>);
export const IcUpload = P(<><path d="M12 15V4" /><path d="m7.5 8.5 4.5-4.5 4.5 4.5" /><path d="M4.5 15v4.5h15V15" /></>);
export const IcShare = P(<><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" /></>);
export const IcUsers = P(<><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 19.5c.8-3.3 3.4-5 6.5-5s5.7 1.7 6.5 5" /><path d="M16 5.2a3.3 3.3 0 0 1 0 6.6M18 14.6c1.8.7 3 2.4 3.5 4.9" /></>);
export const IcBriefcase = P(<><rect x="3.5" y="7.5" width="17" height="12" rx="2" /><path d="M9 7.5V5.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3v1.7M3.5 12.5h17" /></>);
export const IcBrush = P(<><path d="M14.5 4.5 19.5 9.5 11 18l-5-5Z" /><path d="M6 13c-2 0-3 1.5-3 3.5V19h2.5C7.5 19 9 18 9 16" /></>);
export const IcGlobe = P(<><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5S9.5 6.1 12 3.5Z" /></>);
export const IcSettings = P(<><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2" /><circle cx="12" cy="12" r="6.2" /></>);
export const IcLogout = P(<><path d="M14.5 4.5h-9v15h9" /><path d="M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5" /></>);
export const IcSearch = P(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>);
export const IcMenu = P(<><path d="M4 7h16M4 12h16M4 17h16" /></>);
export const IcDoc = P(<><path d="M6.5 3.5h7l4 4v13h-11Z" /><path d="M13.5 3.5v4h4M9 12.5h6M9 16h6" /></>);
export const IcClock = P(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const IcCheck = P(<><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>);
export const IcEye = P(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></>);
export const IcChevron = P(<path d="m9.5 6 6 6-6 6" />);
export const IcCalendar = P(<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
export const IcChat = P(<><path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5Z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" strokeWidth={2.4} /></>);
export const IcContacts = P(<><rect x="4" y="3.5" width="16" height="17" rx="2" /><circle cx="12" cy="10" r="2.8" /><path d="M7.5 17c.8-2 2.4-3 4.5-3s3.7 1 4.5 3" /></>);
export const IcKey = P(<><circle cx="8" cy="15" r="4" /><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2" /></>);
export const IcFunnel = P(<><path d="M3.5 5h17l-6.5 7.5V19l-4 1.5v-8Z" /></>);
export const IcChart = P(<><path d="M4 20.5h16" /><rect x="5.5" y="12" width="3" height="6" rx="1" /><rect x="10.5" y="7" width="3" height="11" rx="1" /><rect x="15.5" y="4" width="3" height="14" rx="1" /></>);
export const IcShield = P(<><path d="M12 3.5 4.5 6.5v5.2c0 4.3 3.1 7.6 7.5 8.8 4.4-1.2 7.5-4.5 7.5-8.8V6.5Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>);
export const IcBell = P(<><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>);
export const IcMail = P(<><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>);
export const IcAgent = P(<><rect x="5" y="8" width="14" height="11" rx="3" /><path d="M12 8V4.5M9.5 13h.01M14.5 13h.01M9.5 16h5" /></>);
export const IcWrench = P(<><path d="M14.7 6.3a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3Z" /><path d="M14.7 6.3a4 4 0 0 1 5-2l-2.6 2.6.3 2.1 2.1.3 2.6-2.6a4 4 0 0 1-2 5" /><path d="M8.5 16.5 5 20" /></>);
export const IcInbox = P(<><path d="M3.5 13.5 6 5.5h12l2.5 8v5h-17Z" /><path d="M3.5 13.5h5l1.2 2.5h4.6l1.2-2.5h5" /></>);
