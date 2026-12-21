import React from "react";

export function ResearchNotice({ fa }) {
  return (
    <div className="researchNotice" dir={fa ? "rtl" : "ltr"}>
      <strong>
        {fa ? "فقط برای استفادهٔ پژوهشی (RUO)." : "For Research Use Only (RUO)."}
      </strong>{" "}
      {fa
        ? "برای تشخیص بالینی طراحی نشده است. همهٔ نتایج باید به‌طور مستقل توسط کارشناس بررسی و تأیید شوند."
        : "Not intended for clinical diagnosis. All results require independent expert verification."}
    </div>
  );
}
