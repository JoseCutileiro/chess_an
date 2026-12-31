import { useMemo, type MouseEvent } from 'react';
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PositionAnalysis } from '../../analysis/AnalysisTypes';
import type { GameReport } from '../../analysis/GameReport';
import { evaluationToPawns, formatEvaluation } from '../../chess/EvaluationUtils';
import type { MoveClass } from '../../chess/MoveClassifier';
import type { ParsedGame } from '../../chess/PgnParser';
import { CLASS_STYLE } from '../../utils/classification';

interface Props {
  game: ParsedGame;
  positions: (PositionAnalysis | null)[];
  report: GameReport;
  position: number;
  onSelect: (position: number) => void;
}

interface Point {
  position: number;
  /** Null leaves a gap for positions that are not analysed yet. */
  value: number | null;
  white: number | null;
  black: number | null;
  label: string;
  evaluation: string;
  classification: MoveClass | null;
}

/** Only the moments worth jumping to are marked. */
const MARKED: ReadonlySet<MoveClass> = new Set(['brilliant', 'great', 'mistake', 'blunder']);
const LIMIT = 10;
/** Space beside the plot area, in pixels. */
const PLOT_LEFT = 36;
const PLOT_RIGHT = 8;

export default function AnalysisGraph({ game, positions, report, position, onSelect }: Props) {
  const { points, scale, ticks } = useMemo(() => {
    const evaluations = positions.map((entry) => entry?.lines[0]?.evaluation ?? null);
    const values = evaluations.map((evaluation) => evaluation && evaluationToPawns(evaluation, LIMIT));
    const largest = Math.max(0, ...values.map((value) => Math.abs(value ?? 0)));
    const points = evaluations.map((evaluation, index): Point => {
      const ply = game.plies[index - 1];
      const value = values[index] ?? null;
      return {
        position: index,
        value,
        white: value === null ? null : Math.max(0, value),
        black: value === null ? null : Math.min(0, value),
        label: ply ? `${ply.moveNumber}${ply.color === 'w' ? '.' : '…'} ${ply.san}` : 'Start',
        evaluation: evaluation ? formatEvaluation(evaluation) : '',
        classification: ply ? (report.moves[ply.index]?.classification ?? null) : null,
      };
    });
    // White's moves only, thinned out to about ten labels.
    const whiteMoves = game.plies.filter((ply) => ply.color === 'w');
    const every = Math.max(1, Math.ceil(whiteMoves.length / 10));
    return {
      points,
      scale: Math.max(3, Math.min(LIMIT, Math.ceil(largest))),
      ticks: whiteMoves.filter((_, index) => index % every === 0).map((ply) => ply.index + 1),
    };
  }, [game, positions, report]);

  // Recharts' own click handler reports the last hovered point, which is wrong for taps.
  const selectAt = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left - PLOT_LEFT) / (box.width - PLOT_LEFT - PLOT_RIGHT);
    onSelect(Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1)));
  };

  return (
    <div className="h-48 w-full" data-testid="graph" onClick={selectAt}>
      <ResponsiveContainer>
        <ComposedChart
          data={points}
          margin={{ top: 8, right: PLOT_RIGHT, bottom: 0, left: 0 }}
          style={{ cursor: 'pointer' }}
        >
          <XAxis
            dataKey="position"
            type="number"
            domain={[0, points.length - 1]}
            ticks={ticks}
            interval={0}
            tickFormatter={(value: number) => String(game.plies[value - 1]?.moveNumber ?? '')}
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
            stroke="var(--line)"
          />
          <YAxis
            domain={[-scale, scale]}
            ticks={[-scale, 0, scale]}
            tickFormatter={(value: number) => (value > 0 ? `+${value}` : String(value))}
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
            stroke="var(--line)"
            width={PLOT_LEFT}
          />
          <Area dataKey="white" baseValue={0} fill="#f1f3ef" fillOpacity={0.9} stroke="none" isAnimationActive={false} activeDot={false} />
          <Area dataKey="black" baseValue={0} fill="#0d0f0e" fillOpacity={0.9} stroke="none" isAnimationActive={false} activeDot={false} />
          <ReferenceLine y={0} stroke="var(--muted)" />
          <ReferenceLine x={position} stroke="var(--accent)" strokeWidth={2} />
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--muted)"
            strokeWidth={2}
            isAnimationActive={false}
            activeDot={{ r: 5, fill: 'var(--accent)', stroke: 'var(--panel)', strokeWidth: 2 }}
            dot={({ cx, cy, payload }: { cx?: number; cy?: number; payload?: Point }) => {
              const kind = payload?.classification;
              if (!payload || payload.value === null || !kind || !MARKED.has(kind)) return <g key={payload?.position} />;
              return (
                <circle
                  key={payload.position}
                  cx={cx}
                  cy={cy}
                  r={5}
                  fill={CLASS_STYLE[kind].color}
                  stroke="var(--panel)"
                  strokeWidth={2}
                />
              );
            }}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined;
              if (!active || !point || point.value === null) return null;
              return (
                <div className="panel px-2.5 py-1.5 text-sm shadow-lg">
                  <strong>{point.label}</strong> <span className="tabular-nums">{point.evaluation}</span>
                  {point.classification && <div className="text-muted">{CLASS_STYLE[point.classification].label}</div>}
                </div>
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
