import streamlit as st
st.set_page_config(page_title="CSSD System", layout="wide")
st.markdown(
    '<iframe src="app/static/index.html" '
    'style="width:100%;height:92vh;border:0"></iframe>',
    unsafe_allow_html=True,
)
