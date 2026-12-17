import { Outlet } from "react-router-dom";
import ServerWakeGate from "../../shared/components/ServerWake";
import CheckoutHeader from "../../shared/layout/CheckoutHeader";

const CheckoutLayout = () => {
  return (
    <div className="flex min-h-dvh flex-col">
      <CheckoutHeader />
      <main className="flex-1">
        <ServerWakeGate>
          <Outlet />
        </ServerWakeGate>
      </main>
    </div>
  );
};

export default CheckoutLayout;
