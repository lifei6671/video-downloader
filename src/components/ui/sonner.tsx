import { Toaster as Sonner, type ToasterProps } from "sonner"
import { Loader2Icon } from "lucide-react"

const Toaster = ({ toastOptions, ...props }: ToasterProps) => (
  <Sonner
    theme="dark"
    position="bottom-center"
    offset={24}
    visibleToasts={3}
    closeButton
    richColors={false}
    containerAriaLabel="通知"
    className="toaster group"
    icons={{ loading: <Loader2Icon className="size-4 animate-spin" /> }}
    toastOptions={{
      ...toastOptions,
      unstyled: true,
      closeButtonAriaLabel: "关闭通知",
      classNames: {
        ...toastOptions?.classNames,
        toast: "cn-toast",
        actionButton: "cn-toast-action",
        cancelButton: "cn-toast-action",
        closeButton: "cn-toast-close",
      },
    }}
    {...props}
  />
)

export { Toaster }
