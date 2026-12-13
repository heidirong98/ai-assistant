import css from "../mobile.module.css";

export function JournalDate({
  clock,
  timeZone,
}: {
  clock: Date;
  timeZone?: string;
}) {
  const day = clock.toLocaleDateString("sv-SE", { timeZone });
  const weekday = clock.toLocaleDateString("zh-CN", {
    timeZone,
    weekday: "long",
  });
  return (
    <time className={css.date} dateTime={day}>
      <span>{day.slice(5).replace("-", " / ")}</span>
      {weekday}
    </time>
  );
}
