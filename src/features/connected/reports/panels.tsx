import {BurndownChart} from './burndown-chart';
import { Card, EmptyState, InlineAlert, tableClass, tdClass, thClass } from '@/components/project-ui/kit';
import type { Burndown, ReportSprint, Summary, Velocity } from './queries';

const unavailable = 'Chưa có dữ liệu';
const points = (value: number | null) => value === null ? unavailable : value.toLocaleString('vi-VN');
const remainingColor = '#bf2600';
const scopeColor = '#0052cc';

/** LocalDateTime từ BE là giờ lịch. Hiển thị các thành phần gốc, không đổi múi giờ trình duyệt. */
function reportTime(value: string | null) {
  if (!value) return '—';
  const [date, time] = value.split('T');
  return date.split('-').reverse().join('/') + (time ? ' ' + time.slice(0,5) : '');
}

function Stat({ label, value, count }: { label: string; value: number | null; count?: number | null }) {
  return (
    <div className="rounded border border-[#dfe1e6] px-4 py-3">
      <dt className="text-xs text-[#42526e]">{label}</dt>
      <dd className={value === null ? 'mt-1 text-sm' : 'mt-1 text-2xl font-semibold'}>{points(value)}</dd>
      {count != null && <dd className="mt-1 text-xs text-[#42526e]">{count.toLocaleString('vi-VN')} công việc</dd>}
    </div>
  );
}

export function SummaryPanel({ sprint, data }: { sprint: ReportSprint; data: Summary }) {
  const { current } = data;
  return (
    <div className="space-y-4">
      <p className="text-sm text-[#42526e]">{reportTime(sprint.startDate)} – {reportTime(sprint.endDate)}</p>
      <Card title="Số liệu hiện tại">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Tổng điểm" value={current.totalPoints} />
          <Stat label="Điểm còn lại" value={current.remainingPoints} />
          <Stat label="Tổng số việc" value={current.issueCount} />
          <Stat label="Việc chưa xong" value={current.remainingCount} />
        </dl>
        {current.invalidEstimateCount > 0 && (
          <p className="mt-3 text-sm text-[#974f0c]">{current.invalidEstimateCount} công việc có estimate không hợp lệ.</p>
        )}
      </Card>
      <Card title="Số liệu chốt theo sprint">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Stat label="Cam kết lúc bắt đầu (điểm)" value={data.baselineAvailable ? data.committedPoints : null} count={data.baselineAvailable ? data.committedCount : null} />
          <Stat label="Hoàn thành khi đóng (điểm)" value={data.completedPoints} count={data.completedCount} />
        </dl>
        {!data.baselineAvailable && <p className="mt-3 text-sm text-[#42526e]">Sprint thiếu snapshot lúc bắt đầu.</p>}
        {data.completedPoints === null && (
          <p className="mt-3 text-sm text-[#42526e]">
            {data.state === 'CLOSED' ? 'Sprint đã đóng nhưng thiếu snapshot hoàn thành.' : 'Số điểm hoàn thành được chốt khi đóng sprint.'}
          </p>
        )}
      </Card>
    </div>
  );
}

export function BurndownPanel({ data, committed = null }: { data: Burndown; committed?:number|null }) {
  if (data.points.length === 0) return <EmptyState title="Chưa có lịch sử điểm sprint" description="Sprint này chưa có lịch sử điểm để vẽ biểu đồ." />;
  return (
    <div className="space-y-4">
      {!data.baselineAvailable && (
        <InlineAlert tone="warning">Sprint thiếu snapshot lúc bắt đầu. Lịch sử hiển thị từ lần quan sát đầu tiên.</InlineAlert>
      )}
      <Card title="Công việc còn lại theo thời điểm">
        <p className="mb-3 text-sm text-[#42526e]">
          Bắt đầu ghi nhận {reportTime(data.observedStart)}
          {data.finishedAt && ' · Đóng sprint ' + reportTime(data.finishedAt)}
        </p>
        <div className="overflow-x-auto"><BurndownChart data={data} committed={committed} /></div>
      </Card>
      <Card title="Lịch sử thay đổi">
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead><tr>
              <th scope="col" className={thClass}>Thời điểm</th>
              <th scope="col" className={thClass}>Tổng phạm vi (điểm)</th>
              <th scope="col" className={thClass}>Còn lại (điểm)</th>
              <th scope="col" className={thClass}>Việc còn lại / tổng</th>
            </tr></thead>
            <tbody>{data.points.map((event, index) => (
              <tr key={index}>
                <td className={tdClass}><time dateTime={event.recordedAt}>{reportTime(event.recordedAt)}</time></td>
                <td className={tdClass}>{points(event.totalPoints)}</td>
                <td className={tdClass}>{points(event.remainingPoints)}</td>
                <td className={tdClass}>{event.remainingCount} / {event.issueCount}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function VelocityPanel({ rows }: { rows: Velocity[] }) {
  if (rows.length === 0) return <EmptyState title="Chưa có sprint đã đóng" />;
  const values = rows.map((row) => ({
    ...row,
    commitment: row.baselineAvailable ? row.committedPoints : null,
    completion: row.completionAvailable ? row.completedPoints : null,
  }));
  const max = Math.max(1, ...values.flatMap((row) => [row.commitment ?? 0, row.completion ?? 0]));
  const hasData = values.some((row) => row.commitment !== null || row.completion !== null);
  const series = [
    { field: 'commitment', label: 'Cam kết', color: scopeColor },
    { field: 'completion', label: 'Hoàn thành', color: '#216e4e' },
  ] as const;

  return (
    <div className="space-y-4">
      {hasData && (
        <Card title="Velocity theo sprint đã đóng">
          <ul aria-label="Điểm commitment và hoàn thành theo sprint" className="space-y-4">
            {values.map((row) => (
              <li key={row.sprintId} className="space-y-1">
                <p className="break-words text-sm font-semibold">{row.sprintName}</p>
                {series.map(({ field, label, color }) => (
                  <div key={field} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 text-xs">
                    <span className="text-[#42526e]">{label}</span>
                    {row[field] === null ? <span>{unavailable}</span> : (
                      <div className="flex items-center gap-2">
                        <div aria-hidden="true" className="h-2 flex-1 rounded bg-[#ebecf0]">
                          <div className="h-full rounded" style={{ width: (row[field] / max * 100) + '%', backgroundColor: color }} />
                        </div>
                        <span>{points(row[field])} điểm</span>
                      </div>
                    )}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Snapshot sprint đã đóng">
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead><tr>
              <th scope="col" className={thClass}>Sprint</th>
              <th scope="col" className={thClass}>Đóng lúc</th>
              <th scope="col" className={thClass}>Commitment (điểm)</th>
              <th scope="col" className={thClass}>Hoàn thành (điểm)</th>
            </tr></thead>
            <tbody>{values.map((row) => (
              <tr key={row.sprintId}>
                <th scope="row" className={tdClass}>{row.sprintName}</th>
                <td className={tdClass}>{reportTime(row.finishedAt)}</td>
                <td className={tdClass}>{points(row.commitment)}</td>
                <td className={tdClass}>{points(row.completion)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
