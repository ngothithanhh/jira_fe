'use client';
import {useQuery} from '@tanstack/react-query';
import {connectedReadForActor,connectedRequest} from '../client';
import {useIssueContext} from './queries';
import {assertProject,type IssueDto,type SprintDto} from './model';

/** Issue search chưa trả sprint: chỉ đọc membership của sprint mở, không lấy lịch sử CLOSED làm sprint hiện tại.
 * Không có membership mở thì hiển thị —; không suy ra issue đã hoàn thành thuộc backlog.
 */
export function useOpenSprintMembership(projectId:number){
  const {actor,enabled}=useIssueContext(projectId);
  return useQuery({queryKey:['connected','issue-sprints',actor,projectId],enabled,retry:false,queryFn:({signal})=>connectedReadForActor(actor!,signal,async()=>{
    const sprints=await connectedRequest<SprintDto[]>('sprints/project/'+projectId,{signal},false),map=new Map<number,{id:number;name:string}>();
    for(const sprint of sprints.filter(s=>s.state!=='CLOSED')){
      assertProject(sprint,projectId);
      const issues=await connectedRequest<IssueDto[]>('sprints/'+sprint.sprintId+'/issues',{signal},false);
      for(const issue of issues){assertProject(issue,projectId);if(map.has(issue.issueId))throw Error('Công việc đang thuộc nhiều sprint mở.');map.set(issue.issueId,{id:sprint.sprintId,name:sprint.sprintName});}
    }
    return map;
  })});
}
