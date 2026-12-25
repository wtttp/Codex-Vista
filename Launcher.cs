using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;
[assembly: AssemblyTitle("Codex Vista")]
[assembly: AssemblyVersion("1.1.0.0")]
[assembly: AssemblyCopyright("Copyright 2026 wtttp · MIT")]

sealed class Vista : Form {
    static readonly Assembly App = Assembly.GetExecutingAssembly();
    static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Codex-WideView");
    static readonly string Settings = Path.Combine(Home,"launcher.txt");
    static readonly string Bin = Path.Combine(Home,"runtime","1.1.0");
    string selected="", client="", node="", state="";
    Label version, runtime, note;
    TextBox path;
    Button start;
    static byte[] Resource(string name) {
        using(var s=App.GetManifestResourceStream(name))
        using(var b=new MemoryStream()){ s.CopyTo(b); return b.ToArray(); }
    }
    static ProcessStartInfo Command(string exe,string args,string choice) {
        var p=new ProcessStartInfo(exe,args){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Environment.SystemDirectory};
        p.EnvironmentVariables.Remove("NODE_OPTIONS");
        p.EnvironmentVariables.Remove("NODE_PATH");
        p.EnvironmentVariables["VISTA_CLIENT"]=choice;
        return p;
    }
    static string Run(ProcessStartInfo p) {
        p.RedirectStandardOutput=true; p.StandardOutputEncoding=Encoding.UTF8;
        using(var child=Process.Start(p)){
            if(!child.WaitForExit(30000)){child.Kill();throw new TimeoutException();}
            if(child.ExitCode!=0)throw new InvalidOperationException();
            return child.StandardOutput.ReadToEnd().Trim().TrimStart('\uFEFF');
        }
    }
    static string[] Probe(string choice) {
        var ps=Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe");
        var code=Encoding.UTF8.GetString(Resource("detect-client.ps1")).TrimStart('\uFEFF');
        var result=Run(Command(ps,"-NoProfile -NonInteractive -EncodedCommand "+
            Convert.ToBase64String(Encoding.Unicode.GetBytes(code)),choice)).Replace("\r","").Split('\n');
        if(result.Length!=3||!File.Exists(result[0])||(result[2]!="busy"&&result[2]!="ready"))throw new InvalidDataException();
        return result;
    }
    T Add<T>(T c,string text,int x,int y,int w,int h) where T:Control {
        c.Text=text;c.SetBounds(x,y,w,h);Controls.Add(c);return c;
    }
    Button ActionButton(string text,int x,int w,EventHandler action) {
        var b=Add(new Button(),text,x,277,w,40);
        b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;
        b.BackColor=Color.FromArgb(56,61,77);b.Cursor=Cursors.Hand;b.Click+=action;
        return b;
    }
    Vista(){
        Text="Codex 视界"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
        Font=new Font("Microsoft YaHei UI",10);
        ClientSize=new Size(580,344);FormBorderStyle=FormBorderStyle.FixedDialog;
        MaximizeBox=false;StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(30,33,44);ForeColor=Color.WhiteSmoke;
        Add(new PictureBox{Image=Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom},"",28,25,42,42);
        Add(new Label(),"Codex Vista",81,19,295,43).Font=new Font("Segoe UI",21,FontStyle.Bold);
        Add(new Label(),"v1.1.0",474,34,82,28).ForeColor=Color.LightSteelBlue;
        version=Add(new Label(),"",30,88,520,26);
        path=Add(new TextBox{ReadOnly=true,BorderStyle=BorderStyle.None,BackColor=BackColor,ForeColor=Color.LightSteelBlue},"",32,119,510,28);
        runtime=Add(new Label(),"",30,157,520,28);
        note=Add(new Label(),"",30,202,520,60);note.ForeColor=Color.PeachPuff;
        ActionButton("自动检测",30,116,delegate{selected="";RefreshStatus();});
        ActionButton("手动选择 EXE",156,150,delegate{
            using(var f=new OpenFileDialog{Title="选择官方客户端主程序",Filter="Windows 程序|*.exe",RestoreDirectory=true}){
                if(f.ShowDialog(this)==DialogResult.OK){selected=f.FileName;RefreshStatus();}
            }
        });
        start=ActionButton("启动视界",395,154,delegate{Launch();});
        start.BackColor=Color.FromArgb(81,75,186);AcceptButton=start;
    }
    void RefreshStatus(){
        UseWaitCursor=true;node=client=state="";start.Enabled=false;
        path.Text=selected;version.Text="正在检查客户端…";note.Text="";Refresh();
        try{
            var r=Probe(selected);client=r[0];state=r[2];
            version.Text=(selected==""?"自动检测":"手动选择")+"    ·    "+r[1];path.Text=client;
        }catch{version.Text="未找到兼容的官方客户端";note.Text="请安装商店版，或选择可信安装目录中具有有效 OpenAI 签名的客户端。";}
        runtime.Text="未找到 Node.js 22+，请安装 Node.js 24 并重新检测。";
        foreach(string exe in new[]{
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"nodejs\node.exe")}){
            if(!File.Exists(exe))continue;
            try{
                string v=Run(Command(exe,"--version",""));
                if(new Version(v.TrimStart('v')).Major<22)continue;
                node=exe;runtime.Text="运行环境    ·    Node.js "+v;break;
            }catch{}
        }
        if(state=="busy")note.Text="客户端正在运行。请先保存工作并从托盘退出，再点击自动检测或启动视界。";
        if(state=="ready")note.Text="首次启动后记住选择。按住 Shift 打开视界可重新配置。";
        start.Enabled=client!=""&&node!="";UseWaitCursor=false;
    }
    async void Launch(){
        try{
            if(state=="busy")RefreshStatus();
            if(!start.Enabled||state!="ready")return;
            Directory.CreateDirectory(Bin);
            foreach(string name in App.GetManifestResourceNames())
                File.WriteAllBytes(Path.Combine(Bin,name),Resource(name));
            var p=Command(node,"integrated.mjs",selected);p.WorkingDirectory=Bin;
            note.Text="正在启动，等待客户端响应…";
            Enabled=false;
            using(var child=Process.Start(p)){
                var status=Path.Combine(Home,"status.txt");
                for(int i=0;i<150;i++){
                    await System.Threading.Tasks.Task.Delay(250);
                    if(IsDisposed)return;
                    if(child.HasExited)throw new Exception("未连接到客户端。请检查安装目录、运行环境和后台进程。");
                    string line;
                    try{line=File.ReadAllText(status);}catch(IOException){continue;}
                    if(!line.StartsWith(child.Id+"|",StringComparison.Ordinal))continue;
                    if(line.Contains("窗口控件")||line.Contains("等待聊天窗口")){
                        File.WriteAllText(Settings,selected,Encoding.UTF8);
                        Close();return;
                    }
                }
                throw new Exception("连接超时，请查看客户端窗口。请勿在已有任务运行时重复启动。");
            }
        }catch(Exception e){if(!IsDisposed){Enabled=true;note.Text=e.Message;}}
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        bool check=args.Length>0&&args[0]=="--check";
        try{
            using(var f=new Vista()){
                bool saved=!check&&File.Exists(Settings);
                if(check)f.selected=args.Length>1?args[1]:"";
                else if(saved)f.selected=File.ReadAllText(Settings).Trim();
                bool setup=!saved||args.Length>0||(Control.ModifierKeys&Keys.Shift)!=0;
                if(check){f.RefreshStatus();return f.client==""?2:f.node==""?3:0;}
                f.Shown+=delegate{
                    f.RefreshStatus();
                    if(!setup&&f.start.Enabled&&f.state=="ready")f.Launch();
                };
                Application.Run(f);
            }
            return 0;
        }catch(Exception ex){if(!check)MessageBox.Show(ex.Message,"Codex Vista");return 1;}
    }
}
