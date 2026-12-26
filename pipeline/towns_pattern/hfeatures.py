"""From the additive sums of buildings.c to the numbers that describe the buildings of a place."""
import numpy as np
HN=['houses per km2 (ln)','mean footprint (ln)','front length (ln)','depth (ln)','front within 3 m of the street line','front within 8 m','front beyond 20 m','not near a street','touching a neighbour','next one within 2 m','next one beyond 10 m','in line with the street','square corners','under 35 m2','over 250 m2','height (ln)']
HW=np.array([1.2,1.,.7,.5,.8,.8,.6,.15,.9,.6,.8,.7,.4,.6,.7,1.])
def hshape(b,area,h):
    """b: (n, 48) sums; area: town ground, m2; h: mean height, m -> (n, 16)"""
    b=np.asarray(b,'f8');n=b[:,0];q=b[:,27];g=b[:,25];S=lambda x,k,p:(x+p)/(k+1)
    return np.stack([np.log((n+1)/(area/1e6+.02)),np.log((b[:,1]+100)/(n+1)),np.log((b[:,28]+11)/(q+1)),np.log((b[:,29]+11)/(q+1)),S(b[:,12:14].sum(1),q,.2),S(b[:,12:16].sum(1),q,.5),S(b[:,18:20].sum(1),q,.2),S(n-q,n,.05),S(b[:,20],g,.2),S(b[:,20:22].sum(1),g,.35),S(b[:,24],g,.2),(b[:,26])/(q+1),(b[:,30]+.8)/(n+1),S(b[:,2:4].sum(1),n,.15),S(b[:,9:12].sum(1),n,.1),np.log(np.maximum(h,2.5))],1)
