import {Target,CircleCheck,Clock,ListChecks,CircleAlert,Flag,CalendarDays} from 'lucide-react';
import {MetricCard} from '@/components/project-ui/metric-card';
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

/** Metadata nằm cạnh bộ chọn; ngày giữ giờ lịch của BE, trạng thái không suy theo tên sprint. */
export function SprintMetadata({sprint}:{sprint:ReportSprint}){
  const state={FUTURE:'Chưa bắt đầu',ACTIVE:'Đang chạy',CLOSED:'Đã đóng'}[sprint.state];
  return <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs text-[#5e6c84]"><span className={`rounded px-2 py-1 font-semibold ${sprint.state==='CLOSED'?'bg-[#dcfff1] text-[#216e4e]':sprint.state==='ACTIVE'?'bg-[#e9f2ff] text-[#0052cc]':'bg-[#f1f2f4] text-[#44546f]'}`}>{state}</span><span className="flex items-center gap-2"><CalendarDays size={16} aria-hidden="true"/>{reportTime(sprint.startDate)} – {reportTime(sprint.endDate)}</span></div>;
}

/** Chỉ thay phân cấp trình bày: dữ liệu hiện tại và snapshot lịch sử giữ nguyên nguồn/điều kiện null. */
export function SummaryPanel({ sprint, data }: { sprint: ReportSprint; data: Summary }) {
  const { current } = data;
  return (
    <div className="space-y-6">
      <section aria-label="Số liệu hiện tại" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-[#172b4d]">Số liệu hiện tại</h2><span className="text-xs text-[#5e6c84]">Công việc đang thuộc sprint</span></div>
        <div className="grid grid-cols-2 gap-y-5 rounded-md border border-[#e0e4ea] bg-white py-5 xl:grid-cols-4 [&>div]:rounded-none [&>div]:border-0 [&>div]:px-5 [&>div]:py-0 [&>div:nth-child(odd)]:border-r xl:[&>div:not(:last-child)]:border-r">
          <MetricCard label="Tổng điểm" icon={<Target/>} value={points(current.totalPoints)} detail="điểm"/>
          <MetricCard label="Điểm còn lại" icon={<Clock/>} value={points(current.remainingPoints)} detail="điểm"/>
          <MetricCard label="Tổng số việc" icon={<ListChecks/>} value={points(current.issueCount)} detail="công việc"/>
          <MetricCard label="Việc chưa xong" icon={<CircleAlert/>} value={points(current.remainingCount)} detail="công việc"/>
        </div>
        {current.invalidEstimateCount > 0 && <p className="text-sm text-[#974f0c]">{current.invalidEstimateCount} công việc có estimate không hợp lệ.</p>}
      </section>
      <section aria-label="Số liệu chốt theo sprint" className="space-y-3">
        {/* So sánh cùng một chỉ số trên một hàng; thiếu snapshot vẫn là null, không lấy live totals thay vào. */}
        <Card title="Số liệu chốt theo sprint" icon={<Flag/>}>
          <p className="mb-4 text-xs text-[#5e6c84]">Cam kết và kết quả được ghi nhận lúc bắt đầu và đóng sprint.</p>
          <table className={tableClass}>
            <thead><tr><th scope="col" className={thClass}>Chỉ số</th><th scope="col" className={thClass}><span className="inline-flex items-center gap-2"><Target size={16} aria-hidden="true"/>Lúc bắt đầu</span></th><th scope="col" className={thClass}><span className="inline-flex items-center gap-2"><CircleCheck size={16} aria-hidden="true"/>Khi đóng sprint</span></th></tr></thead>
            <tbody>{[
              {label:'Điểm công việc',before:data.baselineAvailable?data.committedPoints:null,after:data.completedPoints},
              {label:'Số công việc',before:data.baselineAvailable?data.committedCount:null,after:data.completedCount},
            ].map(row=><tr key={row.label}><th scope="row" className={`${tdClass} font-medium text-[#44546f]`}>{row.label}</th><td className={`${tdClass} ${row.before===null?'text-sm text-[#5e6c84]':'text-xl font-semibold tabular-nums'}`}>{points(row.before)}</td><td className={`${tdClass} ${row.after===null?'text-sm text-[#5e6c84]':'text-xl font-semibold tabular-nums text-[#216e4e]'}`}>{points(row.after)}</td></tr>)}</tbody>
          </table>
        </Card>
        {!data.baselineAvailable && <p className="text-sm text-[#42526e]">Sprint thiếu snapshot lúc bắt đầu.</p>}
        {data.completedPoints === null && <p className="text-sm text-[#42526e]">{data.state==='CLOSED'?'Sprint đã đóng nhưng thiếu snapshot hoàn thành.':'Số điểm hoàn thành được chốt khi đóng sprint.'}</p>}
      </section>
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
