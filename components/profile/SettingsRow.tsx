import './SettingsRow.css';
const iconPaths: Record<string,string> = {
bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
moon:'M20 15.5A8 8 0 0 1 8.5 4 8 8 0 1 0 20 15.5Z',
shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z',
key:'M21 2l-2 2m-7.6 7.6a5 5 0 1 1-7.1 7.1 5 5 0 0 1 7.1-7.1Zm0 0L17 6l3 3-3 3',
globe:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
volume:'M11 5 6 9H2v6h4l5 4V5Zm4 4a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
help:'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
logout:'M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7',
};
type Props={icon:string;title:string;detail:string;danger?:boolean;disabled?:boolean;onClick?:()=>void};
export default function SettingsRow({icon,title,detail,danger=false,disabled=true,onClick}:Props){
return <button type="button" className={`settings-row${danger?' settings-row-danger':''}`} disabled={disabled} onClick={onClick} aria-label={`${title}. ${detail}`}>
<span className="settings-row-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={iconPaths[icon]??iconPaths.help}/></svg></span>
<span className="settings-row-title">{title}</span><span className="settings-row-detail">{detail}</span><span className="settings-row-chevron" aria-hidden="true">›</span>
</button>;
}
