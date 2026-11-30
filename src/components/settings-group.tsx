import type { ComponentProps, ReactNode } from 'react';
import { Switch } from 'radix-ui';

export function SettingsSwitch(props:ComponentProps<typeof Switch.Root>) {
  return <Switch.Root className="settings-switch" {...props}><Switch.Thumb className="settings-switch-thumb"/></Switch.Root>;
}

export function SettingsGroup({title,actions,children,className=''}:{title?:ReactNode;actions?:ReactNode;children:ReactNode;className?:string}) {
  return <section className={`settings-group ${className}`}>
    {(title||actions)&&<header className="settings-group-heading">{title&&<h3>{title}</h3>}{actions}</header>}
    <div className="settings-group-body">{children}</div>
  </section>;
}

export function SettingsRow({label,description,htmlFor,labelId,children,error,className='',wide=false,...props}:Omit<ComponentProps<'div'>,'children'> & {
  label:ReactNode;description?:ReactNode;htmlFor?:string;labelId?:string;children?:ReactNode;error?:ReactNode;wide?:boolean;
}) {
  return <div className={`settings-row ${wide?'settings-row-wide ':''}${className}`} {...props}>
    <div className="settings-row-copy">{htmlFor?<label id={labelId} htmlFor={htmlFor} className="settings-row-label">{label}</label>:<div id={labelId} className="settings-row-label">{label}</div>}
      {description&&<div className="settings-row-description">{description}</div>}
    </div>
    <div className="settings-row-control">{children}{error&&<div className="settings-row-error">{error}</div>}</div>
  </div>;
}
