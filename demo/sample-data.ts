// サンプルデータ（すべて架空のデモ用です。実データは含みません）
// Office3D コンポーネントに渡す OfficeSnapshot / OfficeProject の形の例。
import type { OfficeProject, OfficeSnapshot } from "../src/Office3D";

export const sampleSnapshot: OfficeSnapshot = {
  memory: { sizeKb: 128.4, lines: 1200, fileCount: 42, updatedLabel: "サンプル" },
  spaces: [
    { name: "ダッシュボード（サンプル）", note: "" },
    { name: "コマンドセンターHUD（サンプル）", note: "" },
  ],
  skills: [
    { name: "sample-skill-a", custom: false },
    { name: "sample-skill-b", custom: true },
  ],
  tasks: [
    { name: "毎朝のブリーフィング（サンプル）", schedule: "daily 08:00", enabled: true },
    { name: "週次レポート（サンプル）", schedule: "weekly Mon 09:00", enabled: false },
  ],
  services: [
    { name: "メール（サンプル）", status: "connected" },
    { name: "カレンダー（サンプル）", status: "connected" },
  ],
  team: [
    { id: "main", name: "本家（サンプル）", tasks: ["全体統括"] },
    { id: "no1", name: "一号（サンプル）", tasks: ["プロジェクトA運営"] },
    { id: "no2", name: "二号（サンプル）", tasks: ["品質チェック"] },
    { id: "no3", name: "三号（サンプル）", tasks: ["レビュー"] },
    { id: "no4", name: "四号（サンプル）", tasks: ["下書き作成"] },
    { id: "no5", name: "五号（サンプル）", tasks: ["制作"] },
    { id: "no6", name: "六号（サンプル）", tasks: ["一次判定"] },
  ],
};

export const sampleProjects: OfficeProject[] = [
  { id: 1, name: "プロジェクトA（サンプル）", detail: "進行中のサンプル案件", status: "active" },
  { id: 2, name: "プロジェクトB（サンプル）", detail: "要対応のサンプル案件", status: "attention" },
  { id: 3, name: "プロジェクトC（サンプル）", detail: "完了したサンプル案件", status: "done" },
];
