import CentralBankCalendarTable from "../../components/CentralBankCalendarTable.jsx";
import ImportCalendrier from "../../components/ImportCalendrier.jsx";

export const metadata = {
  title: "Calendrier économique — BELIEFX",
};

export default function CentralBankCalendarPage() {
  return (
    <>
      <CentralBankCalendarTable />
      <ImportCalendrier />
    </>
  );
}
