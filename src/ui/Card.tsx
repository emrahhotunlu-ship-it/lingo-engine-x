import type { HTMLAttributes, ReactNode } from 'react';

export type Channel = 'cards' | 'grammar' | 'read' | 'listen' | 'write' | 'speak' | 'business' | 'discover';

type Props = HTMLAttributes<HTMLElement> & {
  /** Kanal der Karte; seit dem neutralen Material (O3b) ohne farbige Kante, die Karten sehen überall gleich aus. */
  channel?: Channel;
  as?: 'section' | 'div' | 'article';
  children: ReactNode;
};

export function Card({ channel, as: Tag = 'section', className, children, ...rest }: Props) {
  return (
    <Tag className={`lx-glass rounded-[var(--radius-card)] p-5 sm:p-6 ${className ?? ''}`} data-channel={channel} {...rest}>
      {children}
    </Tag>
  );
}

export function ChannelIcon({ channel, children }: { channel: Channel; children: ReactNode }) {
  return (
    <span className="inline-flex size-9 items-center justify-center rounded-xl bg-surface" style={{ color: `var(--lx-ch-${channel})` }}>
      {children}
    </span>
  );
}
