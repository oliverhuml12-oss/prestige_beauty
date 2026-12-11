# Béžový tah štětcem pod věnováním (podle reference): plné tělo, roztřepené konce, tmavší spodní hrana.
import numpy as np
from PIL import Image, ImageFilter
rng=np.random.default_rng(7)
W,H=1280,264   # 320 x 66 pt při 4 px/pt
x=np.linspace(0,1,W)[None,:]; y=np.linspace(0,1,H)[:,None]
def smooth1d(n,k):
    a=rng.standard_normal(n); ker=np.hanning(k); ker/=ker.sum()
    return np.convolve(np.pad(a,k,mode='wrap'),ker,'same')[k:-k]
# horní a dolní hrana: mírně zvlněné, střed lehce prohnutý
top=0.20+0.03*np.sin(np.pi*x[0])*-1+0.012*smooth1d(W,180)/0.1
bot=0.82+0.02*np.sin(np.pi*x[0])+0.012*smooth1d(W,180)/0.1
body=((y>top[None,:])&(y<bot[None,:])).astype(float)
# konce: každý řádek končí jinde (vlákna), vlevo delší roztřepení
rows=smooth1d(H,9); rows=(rows-rows.min())/(rows.max()-rows.min())
rows2=smooth1d(H,7); rows2=(rows2-rows2.min())/(rows2.max()-rows2.min())
yy=np.linspace(0,1,H)
edge_fade=np.clip(1-np.abs(yy-0.51)/0.33,0,1)  # řádky u kraje kratší
lstart=0.02+0.16*(1-rows*0.7-edge_fade*0.3)
rend=0.985-0.10*(1-rows2*0.7-edge_fade*0.3)
fib=(x>lstart[:,None])&(x<rend[:,None])
a=body*fib
# jemná zrnitost vláken jen v koncových zónách
zone=np.clip(np.maximum((0.22-x)/0.2,(x-0.86)/0.14),0,1)
grain=np.clip(smooth1d(H,3)[:,None]*0.0+rng.random((H,1)),0,1)
a=a*(1-zone*(grain<0.35)*0.7)
# průhlednost přes délku: na koncích slabší
a=a*(0.55+0.45*np.clip(np.minimum(x/0.25,(1-x)/0.12),0,1))
A=Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2.2))
# barva: světlý krémově béžový střed, teplejší taupe dole a na koncích
c_light=np.array([0xF3,0xEA,0xDE]); c_mid=np.array([0xE6,0xD6,0xC0]); c_dark=np.array([0xCF,0xB6,0x95])
t=np.clip((y-top[None,:])/(bot-top)[None,:],0,1)
vert=np.where(t<0.45,(t/0.45),1+(t-0.45)/0.55)  # 0..2
col=np.zeros((H,W,3))
m1=vert<=1
for i in range(3):
    col[...,i]=np.where(m1,c_light[i]+(c_mid[i]-c_light[i])*vert,c_mid[i]+(c_dark[i]-c_mid[i])*(vert-1))
endtone=np.clip(np.maximum((0.3-x)/0.3,(x-0.8)/0.2),0,1)[...,None]*0.5
col=col*(1-endtone)+c_dark*endtone
img=Image.fromarray(col.astype('uint8'),'RGB').filter(ImageFilter.GaussianBlur(3))
out=img.convert('RGBA'); out.putalpha(A)
out.save(__import__('os').path.join(__import__('os').path.dirname(__file__),'bake-brush.png'),optimize=True)
