import struct, sys, os, json
def read_sng(path):
    b = open(path,'rb').read()
    assert b[:6]==b'SNGPKG'
    mask = b[10:26]; p=26
    ml, = struct.unpack_from('<Q',b,p); p+=8; me=p+ml
    mc, = struct.unpack_from('<Q',b,p); p+=8
    meta={}
    for _ in range(mc):
        kl,=struct.unpack_from('<i',b,p); p+=4; k=b[p:p+kl].decode(); p+=kl
        vl,=struct.unpack_from('<i',b,p); p+=4; v=b[p:p+vl].decode(); p+=vl
        meta[k]=v
    p=me
    il,=struct.unpack_from('<Q',b,p); p+=8
    c,=struct.unpack_from('<Q',b,p); p+=8
    files=[]
    for _ in range(c):
        nl=b[p]; p+=1; n=b[p:p+nl].decode(); p+=nl
        ln,off=struct.unpack_from('<QQ',b,p); p+=16
        files.append((n,ln,off))
    return b,mask,meta,files
def extract(path,outdir,names=None):
    b,mask,meta,files=read_sng(path)
    os.makedirs(outdir,exist_ok=True)
    import numpy as np
    m=np.frombuffer(mask,dtype=np.uint8)
    for n,ln,off in files:
        if names and not any(x in n for x in names): continue
        d=np.frombuffer(b[off:off+ln],dtype=np.uint8)
        i=np.arange(ln)
        out=d ^ m[i & 15] ^ (i & 0xff).astype(np.uint8)
        open(os.path.join(outdir,n),'wb').write(out.tobytes())
    return meta,files
if __name__=='__main__':
    meta,files=extract(sys.argv[1],sys.argv[2])
    print(json.dumps(meta,indent=0)); print(files)
