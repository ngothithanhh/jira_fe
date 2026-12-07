'use client';
import {ConnectedAvatar} from '../avatars/avatar';
import {roleLabel} from '../display-labels';
import {SelectField} from '@/components/project-ui/select-field';
import {ProjectPageHeader as PageHeading} from '../projects/page-header';

import { useState } from 'react';
import { Crown, Plus } from 'lucide-react';
import { Avatar, Btn, EmptyState, InlineAlert, Modal, TabBar, SearchInput, formatDate, tableClass, tdClass, thClass } from '@/components/project-ui/kit';
import { useSession } from '../session';
import { useConnectedProject } from '../projects/queries';
import type { ProjectDto } from '../projects/model';
import { ProjectInvitations } from '../invitations/project-panel';
import { useMemberRoles, useMembers, useMemberWrite, type Member } from './queries';

const manager = 'PROJECT_MANAGER';
const displayName = (member: Member) => member.fullName || member.userName;

export function ConnectedMembers({ projectId }: { projectId: number }) {
  const session = useSession();
  const project = useConnectedProject(projectId);
  const actor = session.data?.user.userId;
  if (actor === undefined || session.switching || !project.data) return null;
  const { context } = project.data;
  const can = (permission: string) => !project.isError && (context.systemAdmin || context.projectPermissions.includes(permission));
  return <MemberScreen key={actor + ':' + projectId} actor={actor} project={project.data.project} canAdd={can('ADD_MEMBER')}
    canRemove={can('DELETE_MEMBER')} readFailed={project.isError} reloadProject={() => void project.refetch()} />;
}

function MemberScreen({ actor, project, canAdd, canRemove, readFailed, reloadProject }: {
  actor: number; project: ProjectDto; canAdd: boolean; canRemove: boolean; readFailed: boolean; reloadProject: () => void;
}) {
  const projectId = project.projectId;
  const members = useMembers(actor, projectId);
  const roles = useMemberRoles(actor, projectId, canAdd);
  const write = useMemberWrite(actor, projectId);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState(0);
  const [adding, setAdding] = useState(false);
  const [invitations, setInvitations] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [editing,setEditing]=useState<{member:Member;roleId:number}|null>(null);
  const all = members.data ?? [];
  const normalized = search.trim().toLocaleLowerCase('vi');
  const visible = all.filter((member) => (!roleFilter || member.roleId === roleFilter)
    && [member.fullName, member.userName, member.email].some((field) => field?.toLocaleLowerCase('vi').includes(normalized)))
    .sort((a, b) => displayName(a).localeCompare(displayName(b), 'vi'));
  const roleFilters = new Map(all.map((member) => [member.roleId, member.role]));
  const leadId = project.leader?.id;
  const managerId = all.find((member) => member.role.toUpperCase() === manager)?.userId;
  const ready = members.isSuccess && roles.isSuccess && !roles.isFetching;

  function closeDialogs() {
    setAdding(false);
    setRemoving(null);
    setEditing(null);
    write.clearError();
  }

  return (
    <div className="space-y-4">
      <PageHeading
        title="Thành viên"
        description="Vai trò thành viên áp dụng trong dự án này."
        breadcrumbs={[{ label: 'Dự án', href: '/app/projects' }, { label: project.projectName, href: '/app/projects/' + projectId + '/overview' }, { label: 'Thành viên' }]}
        actions={canAdd && (
          <Btn variant="primary" disabled={!ready || write.busy || write.uncertain || !roles.data.length} onClick={() => { setInvitations(true); setAdding(true); }}>
            <Plus /> Mời thành viên
          </Btn>
        )}
      />
      {canAdd && <TabBar label="Quản lý thành viên" tabs={[{value:'members',label:'Thành viên'},{value:'invitations',label:'Lời mời'}]} value={invitations?'invitations':'members'} onChange={value=>setInvitations(value==='invitations')}/>}
      {(canAdd || readFailed) && <ProjectInvitations actor={actor} projectId={projectId} roles={roles.data ?? []}
        hasManager={managerId !== undefined} canWrite={canAdd} visible={invitations && canAdd}
        create={adding} close={() => setAdding(false)} reloadProject={reloadProject} />}
      {(!invitations || !canAdd) && <>
      {project.leader && (
        <p className="flex items-center gap-2 text-sm">
          Trưởng dự án <strong>{project.leader.userName}</strong>
        </p>
      )}
      {!canAdd && !canRemove && <InlineAlert tone="info">Bạn chỉ có quyền xem danh sách thành viên.</InlineAlert>}
      {canAdd && roles.isError && (
        <InlineAlert tone="error">{roles.error.message} <Btn onClick={() => void roles.refetch()}>Tải lại vai trò</Btn></InlineAlert>
      )}
      {members.isPending && <p role="status">Đang tải thành viên…</p>}
      {members.isError && (
        <InlineAlert tone="error">{members.error.message} <Btn onClick={() => void members.refetch()}>Tải lại thành viên</Btn></InlineAlert>
      )}
      {members.isSuccess && (
        <>
          <div className="flex flex-wrap gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Tên hoặc email" label="Tìm thành viên" />
            <SelectField aria-label="Lọc vai trò" value={roleFilter} onValueChange={nextValue=>setRoleFilter(Number(nextValue))} className="w-auto">
              <option value={0}>Mọi vai trò</option>
              {[...roleFilters].map(([id, name]) => <option key={id} value={id}>{roleLabel(name)}</option>)}
            </SelectField>
          </div>
          {!visible.length ? (
            <EmptyState title={all.length ? 'Không có thành viên khớp' : 'Chưa có thành viên'}
              action={all.length > 0 && <Btn onClick={() => { setSearch(''); setRoleFilter(0); }}>Xóa bộ lọc</Btn>} />
          ) : (
            <div className="overflow-x-auto rounded border border-[#dfe1e6]">
              <table className={tableClass} aria-label="Thành viên dự án">
                <thead><tr>
                  <th scope="col" className={thClass}>Thành viên</th>
                  <th scope="col" className={thClass}>Email</th>
                  <th scope="col" className={thClass}>Vai trò trong dự án</th>
                  <th scope="col" className={thClass}>Tham gia</th>
                  {canRemove && <th scope="col" className={thClass}>Thao tác</th>}
                </tr></thead>
                <tbody>{visible.map((member) => (
                  <tr key={member.userId} className="hover:bg-[#f4f5f7]">
                    <td className={tdClass}>
                      <span className="flex items-center gap-2">
                        <ConnectedAvatar userId={member.userId} projectId={projectId} name={displayName(member)} size={28}/>
                        <span className="font-medium">{displayName(member)}</span>
                        {leadId === member.userId && <Crown size={13} aria-label="Trưởng dự án" />}
                      </span>
                    </td>
                    <td className={tdClass}>{member.email}</td>
                    <td className={tdClass}>
                      {/* Chỉ mở bản nháp khi người dùng chọn Sửa; thay option không tự gửi API. */}
                      <span className="inline-flex items-center gap-2"><span className="rounded bg-[#e9f2ff] px-2 py-1 text-xs font-semibold text-[#0747a6]">{roleLabel(member.role)}</span>{canAdd&&roles.isSuccess&&<Btn variant="subtle" aria-label={'Sửa vai trò của '+displayName(member)} disabled={write.busy||write.uncertain||readFailed||members.isError} onClick={()=>{write.clearError();setEditing({member,roleId:member.roleId});}}>Sửa</Btn>}</span>
                    </td>
                    <td className={tdClass}><time dateTime={member.assignedAt ?? undefined}>{formatDate(member.assignedAt)}</time></td>
                    {canRemove && <td className={tdClass}>
                      <Btn variant="subtle" className="text-[#c9372c] hover:bg-[#ffebe6]" title={leadId===member.userId?'Không thể gỡ trưởng dự án':undefined} disabled={write.busy || write.uncertain || readFailed || members.isError || leadId === member.userId} aria-label={'Gỡ ' + displayName(member)}
                        onClick={() => { write.clearError(); setRemoving(member); }}>Gỡ</Btn>
                    </td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
      </>}
      {write.busy && <p role="status">Đang cập nhật thành viên…</p>}
      {write.uncertain&&<InlineAlert tone="warning">Kết quả đã lưu nhưng chưa đồng bộ. <Btn onClick={()=>window.location.reload()}>Tải lại trang</Btn></InlineAlert>}
      {write.error && !adding && !removing && !editing && <InlineAlert tone="error">{write.error}</InlineAlert>}
      {canRemove&&leadId&&<p className="text-xs text-[#44546f]">Không thể gỡ trưởng dự án khỏi dự án đang phụ trách.</p>}
      {editing&&<Modal open title={'Đổi vai trò của '+displayName(editing.member)} onOpenChange={open=>{if(!open&&!write.busy)closeDialogs();}} footer={<><Btn disabled={write.busy} onClick={closeDialogs}>Hủy</Btn><Btn variant="primary" disabled={!canAdd||write.busy||write.uncertain||readFailed||members.isError||roles.isError||!roles.data?.some(r=>r.role===editing.roleId)||editing.roleId===editing.member.roleId||all.find(m=>m.userId===editing.member.userId)?.roleId!==editing.member.roleId} onClick={()=>void write.submit({kind:'role',userId:editing.member.userId,roleId:editing.roleId,expectedRoleId:editing.member.roleId},closeDialogs)}>Lưu vai trò</Btn></>}>
        <p className="mb-3 text-sm">Vai trò chỉ áp dụng trong dự án này.</p>
        <SelectField aria-label="Vai trò mới" value={editing.roleId} disabled={write.busy||write.uncertain||!canAdd} onValueChange={value=>setEditing({...editing,roleId:Number(value)})}>
          {!roles.data?.some(r=>r.role===editing.member.roleId)&&<option value={editing.member.roleId} disabled>{roleLabel(editing.member.role)}</option>}
          {roles.data?.map(r=><option key={r.role} value={r.role} disabled={r.roleName.toUpperCase()===manager&&managerId!==undefined&&managerId!==editing.member.userId}>{roleLabel(r.roleName)}</option>)}
        </SelectField>
        {all.find(m=>m.userId===editing.member.userId)?.roleId!==editing.member.roleId&&<InlineAlert tone="error">Thành viên hoặc vai trò đã thay đổi. Đóng và tải lại danh sách.</InlineAlert>}
        {write.error&&<InlineAlert tone="error">{write.error}</InlineAlert>}{(!canAdd||readFailed||members.isError||roles.isError)&&<InlineAlert tone="error">Chưa xác nhận được quyền hoặc dữ liệu mới nhất. Vui lòng tải lại.</InlineAlert>}
      </Modal>}
      {removing && (canRemove || readFailed) && (
        <Modal open title={'Gỡ ' + displayName(removing) + ' khỏi dự án?'}
          onOpenChange={(open) => { if (!open && !write.busy) closeDialogs(); }}
          footer={<>
            <Btn variant="subtle" disabled={write.busy} onClick={closeDialogs}>Hủy</Btn>
            <Btn variant="danger" disabled={write.busy||write.uncertain||readFailed||!canRemove}
              onClick={() => void write.submit({ kind: 'remove', userId: removing.userId }, closeDialogs)}>Gỡ thành viên</Btn>
          </>}>
          <p className="text-sm">Vai trò thành viên của người này sẽ bị gỡ khỏi dự án.</p>
          {write.error && <InlineAlert tone="error">{write.error}</InlineAlert>}
        </Modal>
      )}
    </div>
  );
}
