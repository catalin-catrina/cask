import { Outlet } from "react-router-dom";
import ServerWakeGate from "../../shared/components/ServerWake";
import Header from "../../shared/layout/Header";
import Footer from "../../shared/layout/Footer";
import CartDrawer from "../cart/components/CartDrawer";
import Toaster from "../../shared/components/Toaster";

const MainLayout = () => {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex-1">
        <ServerWakeGate>
          <Outlet />
        </ServerWakeGate>
      </main>
      <Footer />
      <CartDrawer />
      <Toaster />
    </div>
  );
};

export default MainLayout;
