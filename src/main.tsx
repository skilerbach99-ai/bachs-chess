import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

class AppErrorBoundary extends React.Component<{children:React.ReactNode},{error:Error|null}>{
  state={error:null as Error|null};
  static getDerivedStateFromError(error:Error){return {error};}
  componentDidCatch(error:Error,info:React.ErrorInfo){
    console.error('Bachs Chess application render error:',error,info.componentStack);
  }
  render(){
    if(this.state.error){
      return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:'24px',background:'#101a16',color:'#f3f5ee',fontFamily:'system-ui'}}>
        <section style={{maxWidth:'720px',width:'100%',padding:'28px',border:'1px solid #735c32',borderRadius:'16px',background:'#18251f'}}>
          <div style={{fontSize:'12px',letterSpacing:'2px',color:'#d8b96d',fontWeight:800}}>BÁCH'S CHESS · APPLICATION ERROR</div>
          <h1 style={{fontSize:'24px',margin:'12px 0'}}>Ứng dụng gặp lỗi khi khởi chạy</h1>
          <p style={{color:'#c7d0c5',lineHeight:1.6}}>Trang không còn trắng hoàn toàn. Hãy gửi nguyên văn thông báo bên dưới để đội phát triển xác định module gây lỗi.</p>
          <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:'14px',borderRadius:'8px',background:'#0b120f',color:'#ffbdb1',fontSize:'12px'}}>{this.state.error.message}</pre>
          <button onClick={()=>window.location.reload()} style={{padding:'11px 16px',border:0,borderRadius:'8px',background:'#d6b56a',color:'#1a2118',fontWeight:800,cursor:'pointer'}}>Tải lại ứng dụng</button>
        </section>
      </main>;
    }
    return this.props.children;
  }
}
const root=document.getElementById('root');
if(!root)throw new Error('Không tìm thấy phần tử #root trong index.html');
ReactDOM.createRoot(root).render(<React.StrictMode><AppErrorBoundary><App/></AppErrorBoundary></React.StrictMode>);
