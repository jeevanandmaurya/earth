# python join.py NAME : the net and what it has to be told go into the app
import sys,struct,os
n=open(sys.argv[1]+'.net','rb').read(); s=open(sys.argv[1]+'.store','rb').read(); n+=b'\0'*(-len(n)%4); open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../web/assets/growth.bin'),'wb').write(struct.pack('<I',len(n))+n+s); print(len(n)+len(s)+4)
