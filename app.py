import streamlit as st
st.set_page_config(page_title="CSSD System")
st.markdown(
    '<meta http-equiv="refresh" content="0; url=app/static/index.html">',
    unsafe_allow_html=True,
)
st.link_button("Open CSSD System", "app/static/index.html")
