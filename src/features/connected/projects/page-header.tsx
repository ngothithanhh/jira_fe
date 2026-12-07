'use client';
import type {ComponentProps} from 'react';
import {useParams} from 'next/navigation';
import {PageHeading} from '@/components/project-ui/kit';
import {projectIdFromRoute} from './model';
import {useConnectedProject} from './queries';

/** Header lấy projectId từ URL và tên từ cache đã kiểm quyền; không tự suy tên từ ID hoặc gọi API ghi.
 * Các trang trong dự án dùng cùng đường dẫn và thứ tự tiêu đề/hành động; trang ngoài dự án giữ breadcrumb caller.
 */
export function ProjectPageHeader(props:ComponentProps<typeof PageHeading>) {
  const params=useParams<{projectId?:string}>();
  const id=projectIdFromRoute(params?.projectId||'');
  const project=useConnectedProject(id).data?.project;
  const breadcrumbs=project?[
    {label:'Dự án',href:'/app/projects'},
    {label:project.projectName,href:`/app/projects/${project.projectId}/overview`},
    ...(props.title===project.projectName?[]:[{label:props.title}]),
  ]:props.breadcrumbs;
  return <PageHeading {...props} breadcrumbs={breadcrumbs}/>;
}
