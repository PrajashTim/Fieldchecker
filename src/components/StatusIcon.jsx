import React from 'react';
import { IconBan, IconCheck, IconHelp, IconX } from './Icons';

const GLYPH = { free: IconCheck, check: IconHelp, busy: IconX, closed: IconBan };

const StatusIcon = ({ state, size = 14 }) => {
  const Glyph = GLYPH[state] || IconHelp;
  return <span className="status-icon"><Glyph size={size} strokeWidth={3} /></span>;
};

export default StatusIcon;
