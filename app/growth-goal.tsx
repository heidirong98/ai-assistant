import { Target } from "lucide-react";
import styles from "./growth.module.css";

export function GrowthGoal({ goal }: { goal?: string }) {
  if (!goal) return null;
  if (goal.length > 72 || goal.includes("\n"))
    return (
      <details className={styles.disclosure}>
        <summary>我的长期目标</summary>
        <p>{goal}</p>
      </details>
    );
  return (
    <p className={styles.goal}>
      <Target size={15} />
      {goal}
    </p>
  );
}
