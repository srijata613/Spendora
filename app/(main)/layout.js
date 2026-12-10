import React from "react";
import { auth } from "@clerk/nextjs/server";
import AIAssistant from "@/components/ai-assistant";

const MainLayout = async ({ children }) => {
  await auth.protect();

  return (
    <>
      <div className="container mx-auto my-32">
        {children}
      </div>

      <AIAssistant />
    </>
  );
};

export default MainLayout;