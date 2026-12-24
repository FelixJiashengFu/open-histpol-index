interface DescTagProps {
  tag: string;
  isSynthetic: boolean;
}

export function DescTag({ tag, isSynthetic }: DescTagProps) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border mr-1.5 align-middle leading-none ${
        isSynthetic ? '' : 'font-mono-num'
      }`}
      style={
        isSynthetic
          ? {
              borderColor: 'var(--border-default)',
              backgroundColor: 'var(--bg-surface-alt)',
              color: 'var(--text-muted)',
            }
          : {
              borderColor: 'var(--border-strong)',
              color: 'var(--text-muted)',
            }
      }
    >
      {tag}
    </span>
  );
}
