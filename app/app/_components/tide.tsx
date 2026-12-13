import { JournalDate } from "./journal-date";
import ui from "./coach.module.css";

export function TideHeading({
  children,
  clock,
}: {
  children: string;
  clock: Date;
}) {
  const split = children.indexOf("，") + 1;
  return (
    <div className={ui.tide}>
      <JournalDate clock={clock} timeZone="Asia/Shanghai" />
      <h2 className={ui.heading}>
        {split > 0 ? (
          <>
            {children.slice(0, split)}
            <br />
            {children.slice(split)}
          </>
        ) : (
          children
        )}
      </h2>
    </div>
  );
}
