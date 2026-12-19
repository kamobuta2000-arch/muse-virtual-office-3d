// デモ用エントリ: Office3D をサンプルデータだけで単体表示する最小例。
// 使い方の目安として置くもので、実データ連携は含みません。
import { useState } from "react";
import { Office3D } from "../src/Office3D";
import { sampleProjects, sampleSnapshot } from "./sample-data";

export default function App() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 16 }}>
      <h1>3Dバーチャルオフィス（デモ）</h1>
      <Office3D
        snapshot={sampleSnapshot}
        projects={sampleProjects}
        selectedId={selectedId}
        onSelectProject={setSelectedId}
        selectedMemberId={selectedMemberId}
        onSelectMember={setSelectedMemberId}
      />
    </div>
  );
}
