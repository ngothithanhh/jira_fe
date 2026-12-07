/** Font hệ thống hỗ trợ tiếng Việt; dùng chung cho trang và các popup portal. */
export const FONT={fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif'};

// Bề mặt trắng trung tính theo bản thiết kế đã duyệt; màu dành cho nội dung có ý nghĩa trạng thái.
export const CARD_SURFACE='min-w-0 rounded-md border border-[#e0e4ea] bg-white';

// Màu có tên theo ý nghĩa để card/số liệu/icon dùng cùng một bảng màu trên mọi trang.
export type SurfaceTone='neutral'|'blue'|'green'|'red';
export const SURFACE_TONES={
  neutral:{border:'border-[#e0e4ea]',surface:'bg-white',header:'bg-white',text:'text-[#172b4d]',icon:'text-[#6b778c]'},
  blue:{border:'border-[#e0e4ea]',surface:'bg-white',header:'bg-white',text:'text-[#0052cc]',icon:'text-[#6b778c]'},
  green:{border:'border-[#e0e4ea]',surface:'bg-white',header:'bg-white',text:'text-[#216e4e]',icon:'text-[#6b778c]'},
  red:{border:'border-[#e0e4ea]',surface:'bg-white',header:'bg-white',text:'text-[#bf2600]',icon:'text-[#bf2600]'},
} satisfies Record<SurfaceTone,{border:string;surface:string;header:string;text:string;icon:string}>;

// Nhóm do API cung cấp, không suy theo tên vì người quản trị có thể đổi nhãn trạng thái.
export const STATUS_STYLES={
  TO_DO:'bg-[#f1f2f4] text-[#44546f]',
  IN_PROGRESS:'bg-[#e9f2ff] text-[#0052cc]',
  DONE:'bg-[#dcfff1] text-[#216e4e]',
} as const;
