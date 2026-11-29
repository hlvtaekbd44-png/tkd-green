import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, onSnapshot, query, where, updateDoc, doc, serverTimestamp, getDocs } from 'firebase/firestore';
import { Alert, Badge, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded';
import MarkEmailReadRounded from '@mui/icons-material/MarkEmailReadRounded';
import { auth, db } from './firebase';

const timeLabel = value => value?.toDate?.()?.toLocaleString('vi-VN') || 'Vừa nhận';
const roleName = role => role === 'hlv' ? 'HLV' : role === 'member' ? 'Phụ huynh / Võ sinh' : 'Admin';

// Thông báo trong ứng dụng, phân tách theo UID; không sử dụng thông báo giả.
// Admin gửi thủ công. Tự động phát sinh sự kiện và push notification chưa được bật.
export default function ClubNotifications({profile}) {
  const [open,setOpen] = useState(false);
  const [items,setItems] = useState([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [compose,setCompose] = useState(false);
  const [users,setUsers] = useState([]);
  const [recipient,setRecipient] = useState('');
  const [title,setTitle] = useState('');
  const [message,setMessage] = useState('');
  const [searching,setSearching] = useState(false);
  const uid = auth.currentUser?.uid || profile?.uid;
  const isAdmin = profile?.role === 'admin';
  useEffect(()=>{
    if (!uid) {setItems([]);return;}
    return onSnapshot(query(collection(db,'clubNotifications'),where('recipientUid','==',uid)),snap=>{
      setItems(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
      setError('');
    },err=>setError('Không tải được thông báo. Kiểm tra Firestore Rules: '+(err.code||err.message)));
  },[uid]);
  const unread = useMemo(()=>items.filter(n=>!n.readAt),[items]);
  const markOne = async (item)=>{
    if(item.readAt)return;
    try {await updateDoc(doc(db,'clubNotifications',item.id),{readAt:serverTimestamp()});}
    catch(err){setError('Không thể đánh dấu đã đọc: '+(err.message||err.code));}
  };
  const markAll = async ()=>{setBusy(true);try{for(const n of unread) await markOne(n);}finally{setBusy(false);}};
  const loadUsers = async ()=>{
    if(!isAdmin)return;
    setSearching(true);
    try {const snap=await getDocs(collection(db,'users'));
      setUsers(snap.docs.map(d=>({id:d.id,...d.data()})).filter(u=>u.active===true));setCompose(true);setError('');}
    catch(err){setError('Không thể tải danh sách tài khoản nhận thông báo: '+(err.message||err.code));}
    finally{setSearching(false);}
  };
  const send = async ()=>{
    if(!isAdmin||!recipient||!title.trim()||!message.trim()||busy)return;
    if(!users.some(u=>u.id===recipient))return;
    setBusy(true);
    try {await addDoc(collection(db,'clubNotifications'),{
      recipientUid:recipient, senderUid:uid, recipientRole:users.find(u=>u.id===recipient)?.role||'',
      title:title.trim(),body:message.trim(),createdAt:serverTimestamp(),readAt:null,type:'general'
    });setCompose(false);setRecipient('');setTitle('');setMessage('');setError('');}
    catch(err){setError('Không gửi được thông báo: '+(err.message||err.code));}
    finally{setBusy(false);}
  };
  return <>
    <IconButton aria-label={`Thông báo: ${unread.length} chưa đọc`} title="Trung tâm thông báo" onClick={()=>setOpen(true)}
      sx={{width:42,height:42,border:'1px solid',borderColor:'divider',borderRadius:2,flexShrink:0}}>
      <Badge color="error" badgeContent={unread.length} max={99}><NotificationsNoneRounded/></Badge>
    </IconButton>
    <Dialog open={open} onClose={()=>setOpen(false)} fullWidth maxWidth="sm"
      PaperProps={{sx:{m:{xs:1,sm:2},width:{xs:'calc(100% - 16px)',sm:'100%'},maxHeight:{xs:'86dvh',sm:'80vh'},borderRadius:3}}}>
      <DialogTitle sx={{fontWeight:900,pb:1}}>Trung tâm thông báo</DialogTitle>
      <DialogContent dividers sx={{p:{xs:1.5,sm:2}}}>
        <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="center" sx={{mb:2}}>
          <Chip label={`${unread.length} chưa đọc`} color={unread.length?'success':'default'} size="small" />
          <Button size="small" disabled={!unread.length||busy} startIcon={<MarkEmailReadRounded/>} onClick={markAll}>Đánh dấu tất cả</Button>
        </Stack>
        {error&&<Alert severity="warning" sx={{mb:1}}>{error}</Alert>}
        {!items.length&&!error&&<Alert severity="info">Chưa có thông báo được gửi cho tài khoản này.</Alert>}
        <Stack spacing={1}>
          {items.slice(0,100).map(n=><Box key={n.id} sx={{p:1.5,border:'1px solid',borderColor:'divider',bgcolor:n.readAt?'background.paper':'#ecf9ef',borderRadius:2}}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
              <Box sx={{flex:1,minWidth:0}}><Typography fontWeight={850} sx={{overflowWrap:'break-word'}}>{n.title}</Typography>
                <Typography variant="body2" sx={{whiteSpace:'pre-wrap',overflowWrap:'break-word'}}>{n.body}</Typography>
                <Typography color="text.secondary" variant="caption">{timeLabel(n.createdAt)}</Typography></Box>
              {!n.readAt&&<Button size="small" onClick={()=>markOne(n)}>Đã đọc</Button>}
            </Stack>
          </Box>)}
        </Stack>
      </DialogContent>
      <DialogActions sx={{p:1.5,display:'flex',justifyContent:'space-between'}}>
        {isAdmin ? <Button onClick={loadUsers} disabled={searching} variant="outlined">{searching?'Đang tải...':'Gửi thông báo'}</Button>:<span/>}
        <Button onClick={()=>setOpen(false)}>Đóng</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={compose} onClose={()=>setCompose(false)} fullWidth maxWidth="sm">
      <DialogTitle>Gửi thông báo đến tài khoản</DialogTitle>
      <DialogContent sx={{display:'grid',gap:2,pt:'12px !important'}}>
        <Alert severity="info">Giai đoạn đầu: Admin gửi tới một tài khoản; chỉ tài khoản đó xem được. Không gửi SMS hoặc push.</Alert>
        <TextField select fullWidth size="small" label="Tài khoản nhận" value={recipient} onChange={e=>setRecipient(e.target.value)}>
          {users.map(u=><MenuItem key={u.id} value={u.id}>{u.hoTen||u.name||u.email||u.username||u.id} · {roleName(u.role)}</MenuItem>)}
        </TextField>
        <TextField fullWidth label="Tiêu đề" value={title} inputProps={{maxLength:120}} onChange={e=>setTitle(e.target.value)}/>
        <TextField fullWidth multiline minRows={3} label="Nội dung" value={message} inputProps={{maxLength:1200}} onChange={e=>setMessage(e.target.value)}/>
      </DialogContent>
      <DialogActions><Button onClick={()=>setCompose(false)}>Hủy</Button><Button variant="contained" disabled={busy||!recipient||!title.trim()||!message.trim()} onClick={send}>Gửi thông báo</Button></DialogActions>
    </Dialog>
  </>;
}
