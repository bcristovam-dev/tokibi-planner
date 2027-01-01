"""Ilumina a lata do instalador a partir de cor e relevo, para a tampa parecer metal estampado.

Chamado por `gerar-lata.mjs`. Uso: python lata_metal.py <pasta com cor, relevo e dorme em PNG> <pasta de saída>
"""
import sys
import numpy as np, cv2
ENTRADA, SAIDA = sys.argv[1], sys.argv[2]
# Lado das imagens, e coordenadas a partir do centro: X, Y, raio e ângulo. A lata tem raio 640.
S=1400; yy,xx=np.mgrid[0:S,0:S].astype(np.float32); X=(xx-S/2+.5);Y=(yy-S/2+.5); R=np.hypot(X,Y);T=np.arctan2(Y,X)
# Semente fixa: rodar de novo dá a mesma lata.
rng=np.random.default_rng(7)
def sm(a,b,x):
    """Passagem suave de 0 a 1 entre `a` e `b`."""
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def luz(h,cor,metal,forca=1.0,brilho=1.0,grao=None):
    """Cor final de cada ponto. `h` é a altura em px; `cor`, linear de 0 a 1; `metal`, 0 para tinta e 1 para metal; `grao`, os riscos do metal escovado."""
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8*forca; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8*forca
    if grao is not None: gx=gx+grao*(-Y/np.maximum(R,1)); gy=gy+grao*(X/np.maximum(R,1))
    n=np.dstack([-gx,-gy,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    L=np.array([-.45,-.62,.65]);L/=np.linalg.norm(L); H=L+[0,0,1];H/=np.linalg.norm(H)
    d=np.clip(n@L,0,1); s=np.clip(n@H,0,1)
    dif=.42+.78*d
    # reflexo do ambiente: faixa clara em cima, horizonte escuro, rebatimento quente embaixo
    ry=2*n[...,2]*n[...,1]; rx=2*n[...,2]*n[...,0]; e=-ry*.8-rx*.35
    env=.38+.55*sm(-.1,.55,e)+.5*np.exp(-((e-.62)/.12)**2)+.3*np.exp(-((e+.55)/.18)**2)-.2*np.exp(-((e+.12)/.14)**2)
    spec=s**60*.55*brilho+s**12*.10*brilho
    c_metal=cor*(env[...,None]*1.25)+ (s**40*.55)[...,None]*np.array([1,.95,.82])
    c_tinta=cor*dif[...,None]+spec[...,None]+ (np.clip(env-.75,0,1)*.28*brilho)[...,None]
    return c_metal*metal[...,None]+c_tinta*(1-metal[...,None])
def grava(nome,c,a,tam=None):
    """Grava em WebP. `a` é a transparência e `tam`, o lado final."""
    im=np.dstack([np.clip(c,0,1)**(1/2.2)*255,np.clip(a,0,1)*255]).astype(np.uint8)
    im=cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA)
    if tam: im=cv2.resize(im,(tam,tam),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{SAIDA}/{nome}',im,[cv2.IMWRITE_WEBP_QUALITY,90])
lin=lambda c:(c.astype(np.float32)/255)**2.2
ouro=np.array([.86,.55,.19],np.float32)
aro=lambda c,w,a:np.sqrt(np.clip(1-((R-c)/w)**2,0,1))*a
ruido=lambda s,a:cv2.GaussianBlur(rng.standard_normal((S,S)).astype(np.float32),(0,0),s)*a
escova=np.interp(R,np.arange(900),cv2.GaussianBlur(rng.standard_normal((900,1)).astype(np.float32),(1,0),sigmaX=.1,sigmaY=1.2)[:,0]*.05).astype(np.float32)
# ---- tampa
def tampa(arq,nome):
    """Estampa um desenho na tampa."""
    A=cv2.cvtColor(cv2.imread(f'{ENTRADA}/{arq}',-1),cv2.COLOR_BGRA2RGBA); M=cv2.imread(f'{ENTRADA}/relevo.png',-1)[...,0].astype(np.float32)/255
    cor=lin(A[...,:3]); rel=cv2.GaussianBlur(M,(0,0),5)*13+cv2.GaussianBlur(M,(0,0),14)*8
    h=rel+aro(617,24,24)+aro(465,13,9)+ 26*(1-(R/640)**2)
    metal=np.clip(sm(590,594,R)+(sm(460,463,R)*(1-sm(467,470,R))),0,1)
    txt=((A[...,0]>225)&(A[...,1]>185)&(A[...,1]<225)&(A[...,2]<130)&(R>472)).astype(np.float32); txt=cv2.GaussianBlur(txt,(0,0),1); metal=np.maximum(metal,txt*.8)
    cor=np.where((sm(590,594,R)>.5)[...,None],ouro,cor)
    c=luz(h,cor,metal,1.25,1.0,escova*.5*(metal))
    # desgaste leve da borda e um brilho diagonal largo, como verniz
    v=np.exp(-((X*.72+Y*.7+250)/95)**2)*.10+np.exp(-((X*.72+Y*.7+120)/28)**2)*.05
    c=c+(v*(R<590))[...,None]; c*=(1-.28*np.exp(-((R-590)/9)**2))[...,None]
    grava(nome,c,1-sm(638.5,640.5,R));
tampa('cor.png','tampa.webp');tampa('dorme.png','tampa-dorme.webp')
# ---- verso da tampa: metal escovado, aro virado
h=aro(622,20,20)-aro(585,16,8)+ -14*(1-(R/640)**2)+aro(540,7,3)
c=luz(h,np.broadcast_to(ouro*np.array([1,1.04,1.18]),(S,S,3)).copy(),np.ones((S,S),np.float32),1.2,1,escova*1.5)
c*=(1-.35*np.exp(-((R-600)/12)**2))[...,None]
# reflexo em leque do metal torneado
leque=.86+.20*np.cos(2*(T+.9))**4+.10*np.cos(2*(T-.5))**8; c*=leque[...,None]*1.3
grava('verso.webp',c,1-sm(638.5,640.5,R))
# ---- lata aberta
cor=np.broadcast_to(ouro,(S,S,3)).copy(); papel=np.array([1.0,.84,.62],np.float32); m=np.ones((S,S),np.float32)
preg=np.abs(((T/(2*np.pi)*72)%1)-.5)*2
prof=sm(470,560,R)*(1-sm(566,584,R))
h=aro(627,13,15)+preg*13*prof+(ruido(1.3,.4)+ruido(9,1.5))*(R<584)
ch=sm(584,586,R); cor=papel*(1-ch[...,None])+cor*ch[...,None]; m=ch
c=luz(h,cor,m,1.1,.15,escova*.8*ch)
par=sm(584,588,R)*(1-sm(610,616,R)) # parede interna
lado=np.cos(T-np.arctan2(.62,.45)) # lado de baixo à direita recebe luz
c*=(1-par*(.62-.34*lado))[...,None]
# sombra da borda sobre o fundo
d=np.hypot(X-26,Y-34); som=sm(470,592,d)*(R<586); c*=(1-.55*som)[...,None]; c*=(1-.18*sm(380,586,R)*(R<586))[...,None]
grava('lata.webp',c,1-sm(638.5,640.5,R))
# ---- forminha de papel
k=R/640
preg=np.abs(((T/(2*np.pi)*30)%1)-.5)*2
borda=620+preg*18
parede=sm(.60,.68,k)
h=parede*(k-.6)*330+preg*26*sm(.60,.9,k)+ruido(2,.5)
cor=np.broadcast_to(np.array([.97,.92,.84],np.float32),(S,S,3)).copy()
c=luz(h,cor,np.zeros((S,S),np.float32),1.0,.1)
d=np.hypot(X-50,Y-64); c*=(1-.42*sm(290,420,d)*(1-parede))[...,None]; c*=(1-.14*(1-parede))[...,None]
grava('forminha.webp',c,1-sm(-1,1,R-borda),220)
