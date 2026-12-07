/** Font hệ thống hỗ trợ tiếng Việt; dùng chung cho trang và các popup portal. */
export const FONT={fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif'};

// Bề mặt dùng chung chỉ đổi màu nền/viền; giữ góc vuông nhẹ và font của sản phẩm hiện tại.
export const CARD_SURFACE='min-w-0 rounded-[3px] border border-[#cbd9ee] bg-white';

// Màu có tên theo ý nghĩa để card/số liệu/icon dùng cùng một bảng màu trên mọi trang.
export type SurfaceTone='neutral'|'blue'|'green'|'red';
export const SURFACE_TONES={
  neutral:{border:'border-[#cbd9ee]',surface:'bg-white',header:'bg-[#eef2f8]',text:'text-[#172b4d]',icon:'bg-[#e0e7f1] text-[#44546f]'},
  blue:{border:'border-[#b8cff4]',surface:'bg-[#edf4ff]',header:'bg-[#e4eeff]',text:'text-[#0052cc]',icon:'bg-[#d0e2ff] text-[#0052cc]'},
  green:{border:'border-[#a8d9bc]',surface:'bg-[#edf9f1]',header:'bg-[#dff3e7]',text:'text-[#216e4e]',icon:'bg-[#ccebd9] text-[#216e4e]'},
  red:{border:'border-[#f0b6ab]',surface:'bg-[#fff1ee]',header:'bg-[#ffe6df]',text:'text-[#bf2600]',icon:'bg-[#ffd6cb] text-[#bf2600]'},
} satisfies Record<SurfaceTone,{border:string;surface:string;header:string;text:string;icon:string}>;
