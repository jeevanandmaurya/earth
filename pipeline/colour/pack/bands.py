"""True colours are used as the plain satellite bands (red, green, blue), without the band-to-sRGB matrix; done at load time, the files stay as they are."""
import numpy as np
MI=np.linalg.inv(np.array([[-.2082,.3399,.8684],[.2098,.7773,.0129],[1.1818,-.1397,-.0421]])).astype('f4')
def modis(rgb): return np.maximum((rgb@MI.T)[...,::-1],.002)
