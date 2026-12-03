/* Plansy prototype v2: the ONE place tab labels live.
   Decision #32 (DECISIONS.md) is the decision of record. To try another set across the whole
   prototype (tab bars, the home title, the web nav), change TAB_SET below. That is the only line. */
const TAB_SET = 'recommended';

/* icon: Phosphor name on iOS and web (SF Symbols stand-in); ms: Material Symbols Rounded on Android.
   go: the screen the tab opens. home: true marks the tab whose label is also the home screen's large title. */
const TAB_SETS = {
  decision32: {
    name: 'Decision #32 (of record)',
    tabs: [
      { key: 'home', label: 'Tonight', icon: 'house', ms: 'home', go: 'tonight', home: true },
      { key: 'explore', label: 'Explore', icon: 'compass', ms: 'explore', go: 'explore' },
      { key: 'plan', label: 'Plan', icon: 'users-three', ms: 'group', go: 'plans', dot: true },
      { key: 'activity', label: 'Activity', icon: 'bell', ms: 'notifications', go: 'activity' },
      { key: 'me', label: 'Me', avatar: true, ms: 'account_circle', go: 'me' },
    ],
  },
  brandv2: {
    name: 'Brand v2 proposal',
    tabs: [
      { key: 'home', label: 'Today', icon: 'house', ms: 'home', go: 'tonight', home: true },
      { key: 'explore', label: 'Explore', icon: 'compass', ms: 'explore', go: 'explore' },
      { key: 'plan', label: 'Plans', icon: 'calendar-check', ms: 'event_available', go: 'plans', dot: true },
      { key: 'crews', label: 'Crews', icon: 'users-three', ms: 'group', go: 'plans' },
      { key: 'me', label: 'You', avatar: true, ms: 'account_circle', go: 'me' },
    ],
  },
  recommended: {
    name: 'Recommended: #32 structure, two new words',
    tabs: [
      { key: 'home', label: 'Today', icon: 'house', ms: 'home', go: 'tonight', home: true },
      { key: 'explore', label: 'Explore', icon: 'compass', ms: 'explore', go: 'explore' },
      { key: 'plan', label: 'Plans', icon: 'users-three', ms: 'group', go: 'plans', dot: true },
      { key: 'activity', label: 'Activity', icon: 'bell', ms: 'notifications', go: 'activity' },
      { key: 'me', label: 'Me', avatar: true, ms: 'account_circle', go: 'me' },
    ],
  },
};
let ACTIVE_TABS = TAB_SETS[TAB_SET];
const tabLabel = key => (ACTIVE_TABS.tabs.find(t => t.key === key) || {}).label || '';
const homeTitle = () => ACTIVE_TABS.tabs.find(t => t.home).label;
