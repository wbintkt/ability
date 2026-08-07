import { useId } from "react";
import type { Person } from "../types/person";

interface RadarChartProps {
  people: Person[];
  colors: string[];
}

const size = 400;
const center = size / 2;
const radius = 148;
const levels = [20, 40, 60, 80, 100];

const polarPoint = (index: number, total: number, valueRadius: number) => {
  const angle = -Math.PI / 2 + (Math.PI * 2 * index) / total;
  return {
    x: center + valueRadius * Math.cos(angle),
    y: center + valueRadius * Math.sin(angle),
  };
};

const pathFromPoints = (points: Array<{ x: number; y: number }>) =>
  points.map((point) => `${point.x},${point.y}`).join(" ");

export function RadarChart({ people, colors }: RadarChartProps) {
  const dimensions = people[0]?.capabilities ?? [];
  const gradientPrefix = useId().replace(/[^a-zA-Z0-9]/g, "");

  if (people.length === 0 || dimensions.length === 0) {
    return (
      <div className="empty-radar">
        <span>选择人员后显示能力雷达图</span>
      </div>
    );
  }

  return (
    <svg
      className="radar-chart"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="人员能力雷达图"
    >
      <defs>
        {people.map((person, personIndex) => {
          const color = colors[personIndex % colors.length];
          return (
            <radialGradient
              key={person.id}
              id={`${gradientPrefix}-fill-${personIndex}`}
              cx="50%"
              cy="50%"
              r="65%"
            >
              <stop offset="0%" stopColor={color} stopOpacity={people.length > 3 ? 0.1 : 0.16} />
              <stop offset="100%" stopColor={color} stopOpacity={people.length > 3 ? 0.26 : 0.34} />
            </radialGradient>
          );
        })}
      </defs>

      <g>
        {levels.map((level) => {
          const points = dimensions.map((_, index) =>
            polarPoint(index, dimensions.length, (radius * level) / 100),
          );
          return (
            <polygon
              key={level}
              points={pathFromPoints(points)}
              className={`radar-grid ${level === 100 ? "radar-grid-outer" : ""}`}
            />
          );
        })}
      </g>

      <g>
        {dimensions.map((dimension, index) => {
          const edge = polarPoint(index, dimensions.length, radius);
          const label = polarPoint(index, dimensions.length, radius + 26);
          return (
            <g key={dimension.key}>
              <line
                className="radar-axis"
                x1={center}
                y1={center}
                x2={edge.x}
                y2={edge.y}
              />
              <text
                className="radar-label"
                x={label.x}
                y={label.y}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {dimension.label}
              </text>
            </g>
          );
        })}
      </g>

      {people.map((person, personIndex) => {
        const points = person.capabilities.map((capability, index) =>
          polarPoint(
            index,
            person.capabilities.length,
            (radius * capability.score) / 100,
          ),
        );
        const color = colors[personIndex % colors.length];
        return (
          <g
            key={person.id}
            className="radar-person"
            style={{ animationDelay: `${personIndex * 90}ms` }}
          >
            <polygon
              points={pathFromPoints(points)}
              fill={`url(#${gradientPrefix}-fill-${personIndex})`}
              stroke={color}
              strokeWidth="2.5"
            />
            {points.map((point, index) => (
              <circle
                key={`${person.id}-${index}`}
                cx={point.x}
                cy={point.y}
                r="4"
                style={{ fill: "var(--panel)" }}
                stroke={color}
                strokeWidth="2.5"
              />
            ))}
          </g>
        );
      })}

      <text className="radar-score-label" x={center + 8} y={center - radius - 2}>
        100
      </text>
    </svg>
  );
}
