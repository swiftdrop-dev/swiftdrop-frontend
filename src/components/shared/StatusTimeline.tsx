import React from 'react';
import { AlertTriangle, CheckCircle, Clock, Loader } from 'lucide-react';
import type { ParcelStatus, StatusEvent } from '../../types/global.types';
import { buildTimeline, TIMELINE_LABELS } from './timeline-model';

const formatTimelineTime = (value: string | undefined) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Time not recorded';
};

/** The parcel's lifecycle as recorded by tracking, then the steps still ahead. */
export const StatusTimeline: React.FC<{ history: StatusEvent[]; currentStatus: ParcelStatus }> = ({ history, currentStatus }) => {
  const steps = buildTimeline(history, currentStatus);
  return (
    <ul className="timeline" style={{ padding: '8px 0' }} aria-label="Delivery progress">
      {steps.map((step, idx) => (
        <li key={`${step.status}-${idx}`} className="timeline-item" aria-current={step.state === 'active' ? 'step' : undefined}>
          {idx < steps.length - 1 && <span className={`timeline-line ${step.state === 'done' ? 'done' : ''}`} />}
          <div className={`timeline-icon ${step.state === 'exception' ? 'failed' : step.state}`}>
            {step.state === 'done' ? <CheckCircle size={14} />
              : step.state === 'active' ? <Loader size={14} className="animate-spin" />
              : step.state === 'exception' ? <AlertTriangle size={14} />
              : <Clock size={14} />}
          </div>
          <div className="timeline-content">
            <p className="timeline-title">{TIMELINE_LABELS[step.status]}</p>
            {step.event ? (
              <p className="timeline-meta">
                {formatTimelineTime(step.event.timestamp)}
                {step.event.note && ` — ${step.event.note}`}
                {step.event.location && ` · ${step.event.location}`}
              </p>
            ) : (
              <p className="timeline-meta">{step.state === 'todo' ? 'Not yet reached' : step.state === 'active' ? 'Now' : 'Completed'}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
};

export default StatusTimeline;
