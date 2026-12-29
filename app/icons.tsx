const PATHS = {
  search: "M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM13 13l3.5 3.5",
  back: "M12 4.5 6.5 10l5.5 5.5",
  close: "m5.5 5.5 9 9m0-9-9 9",
  send: "M10 16V4.5M5 9.5l5-5 5 5",
  alert: "M10 6.5v4m0 2.8v.2M10 2.8 2.6 16.2h14.8L10 2.8Z",
  tag: "M3.5 4.5v5l7 7 6-6-7-7h-5a1 1 0 0 0-1 1ZM7 7v.1",
  check: "m4.5 10.5 3.5 3.5 7.5-8",
  copy: "M7.5 7.5h8v8h-8zM12.5 7.5v-3h-8v8h3",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
