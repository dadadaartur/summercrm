'use client'

import { useId, useState } from 'react'

export default function DnaVisual({ expanded = false }) {
  const id = useId();
  const [activeNode, setActiveNode] = useState(0);
  const data = [
    { label: "Стратегия", color: "#5e60d9", x: 170, y: 48 },
    { label: "Лидерство", color: "#ba6a9a", x: 274, y: 113 },
    { label: "Продукт", color: "#3e83ae", x: 258, y: 226 },
    { label: "Команды", color: "#4f9c86", x: 125, y: 256 },
    { label: "Изменения", color: "#bf7a4e", x: 62, y: 151 },
  ];
  const selected = data[activeNode];
  return <div className={`dna-visual ${expanded ? "expanded" : ""}`}>
    <svg viewBox="0 0 340 310" role="group" aria-label="Категории профессиональных компетенций">
      <defs>
        <radialGradient id={`${id}-core`}><stop offset="0" stopColor="#6e70de" stopOpacity=".9" /><stop offset="1" stopColor="#242847" /></radialGradient>
        <filter id={`${id}-glow`}><feGaussianBlur stdDeviation="12" /></filter>
      </defs>
      <circle cx="170" cy="155" r="112" fill="none" stroke="#e0e1ec" strokeDasharray="2 8" />
      <circle cx="170" cy="155" r="78" fill="none" stroke="#d7d8e8" />
      <circle cx="170" cy="155" r="48" fill="#6e70de" opacity=".12" filter={`url(#${id}-glow)`} />
      {data.map((node, i) => <g key={node.label} className={i === activeNode ? "dna-node active" : "dna-node"} onMouseEnter={() => setActiveNode(i)} onClick={() => setActiveNode(i)} role="button" tabIndex={0} aria-label={node.label} aria-pressed={i === activeNode}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setActiveNode(i);
          }
        }}>
        <line x1="170" y1="155" x2={node.x} y2={node.y} stroke={node.color} strokeOpacity={i === activeNode ? .65 : .2} />
        <circle cx={node.x} cy={node.y} r={i === activeNode ? 18 : 12} fill={node.color} fillOpacity={i === activeNode ? .18 : .08} />
        <circle cx={node.x} cy={node.y} r="5" fill={node.color} />
      </g>)}
      <circle cx="170" cy="155" r="38" fill={`url(#${id}-core)`} />
      <path d="M154 144c0 10 31 12 31 23M186 144c0 10-31 12-31 23M157 151h26M158 163h24" stroke="white" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
    <div className="dna-stat" style={{ "--accent": selected.color }}>
      <span>{selected.label}</span><strong>—</strong>
      <div aria-hidden="true" />
    </div>
    <div className="dna-label label-top">Системное мышление</div>
    <div className="dna-label label-right">Влияние</div>
    <div className="dna-label label-bottom">Эмпатия</div>
  </div>;
}
