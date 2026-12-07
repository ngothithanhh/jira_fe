/** Hỗ trợ regression chạy qua cả native select cũ và SelectField mới; luôn chọn bằng giá trị API thật. */
async function selectOptionValue(control,choice){
 if(await control.evaluate(el=>el.tagName)==='SELECT')return control.selectOption(choice);
 const page=control.page();await control.click();
 const option=typeof choice==='object'&&choice!==null&&'label'in choice
  ?page.getByRole('option',{name:choice.label,exact:true})
  :page.getByRole('option').and(page.locator('[data-value='+JSON.stringify(String(typeof choice==='object'?choice.value:choice))+']'));
 const value=await option.getAttribute('data-value');await option.click();return [value];
}
module.exports={selectOptionValue};
